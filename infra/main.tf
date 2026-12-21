# Google Cloud architecture for the doctor's WhatsApp assistant: a PROPOSAL, validated with `terraform validate`,
# never applied. The app actually runs with Docker Compose (docker-compose.prod.yml); this is the same app on
# Cloud Run.
#
#   Meta (WhatsApp webhooks) ──HTTPS──▶ Cloud Run "doctor-assistant" ──▶ Cloud SQL PostgreSQL (private IP)
#                                         │ runs as service account doctor-assistant-run
#                                         └─▶ Secret Manager (WhatsApp token, app secret, login, DATABASE_URL…)
#
# Usage: terraform init && terraform plan -var project_id=… -var region=europe-west9 -var image=…

terraform {
  required_version = ">= 1.6"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 6.0"
    }
  }
}

variable "project_id" {
  description = "Google Cloud project that hosts the app"
  type        = string
}

variable "region" {
  description = "Region for Cloud Run, Artifact Registry and Cloud SQL (europe-west9 = Paris: health data stays in France)"
  type        = string
  default     = "europe-west9"
}

variable "image" {
  description = "Container image to run, built by CI from the repository's Dockerfile (Artifact Registry path and tag)"
  type        = string
}

variable "app_url" {
  description = "Public URL of the service (domain mapping), used by the app for absolute links"
  type        = string
  default     = ""
}

provider "google" {
  project = var.project_id
  region  = var.region
}

locals {
  name = "doctor-assistant"
  # Values the app reads as environment variables; each is a Secret Manager secret, filled in outside Terraform
  # (gcloud secrets versions add …) so that no secret value ever lands in the Terraform state.
  secrets = [
    "DATABASE_URL",
    "WHATSAPP_PHONE_NUMBER_ID",
    "WHATSAPP_ACCESS_TOKEN",
    "WHATSAPP_VERIFY_TOKEN",
    "WHATSAPP_APP_SECRET",
    "BACKOFFICE_USER",
    "BACKOFFICE_PASSWORD",
    "BACKOFFICE_SESSION_SECRET",
    "GEMINI_API_KEY",
  ]
}

resource "google_project_service" "apis" {
  for_each           = toset(["run.googleapis.com", "secretmanager.googleapis.com", "artifactregistry.googleapis.com", "sqladmin.googleapis.com"])
  service            = each.value
  disable_on_destroy = false
}

# Where CI pushes the image (the `image` variable points here)
resource "google_artifact_registry_repository" "images" {
  repository_id = local.name
  location      = var.region
  format        = "DOCKER"
  depends_on    = [google_project_service.apis]
}

# The app's runtime identity: Cloud Run runs as this account, and it can only read its own secrets and reach
# Cloud SQL. No key is ever created for it.
resource "google_service_account" "runtime" {
  account_id   = "${local.name}-run"
  display_name = "Doctor assistant (Cloud Run runtime)"
}

resource "google_secret_manager_secret" "app" {
  for_each  = toset(local.secrets)
  secret_id = "${local.name}-${lower(replace(each.value, "_", "-"))}"
  replication {
    user_managed {
      replicas {
        location = var.region
      }
    }
  }
  depends_on = [google_project_service.apis]
}

# The link between the identity and the secrets: read access, secret by secret
resource "google_secret_manager_secret_iam_member" "runtime_reads" {
  for_each  = google_secret_manager_secret.app
  secret_id = each.value.id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.runtime.email}"
}

resource "google_project_iam_member" "runtime_sql" {
  project = var.project_id
  role    = "roles/cloudsql.client"
  member  = "serviceAccount:${google_service_account.runtime.email}"
}

resource "google_cloud_run_v2_service" "app" {
  name     = local.name
  location = var.region
  ingress  = "INGRESS_TRAFFIC_ALL" # Meta must reach the webhook

  template {
    # The service and its runtime identity
    service_account = google_service_account.runtime.email

    # One instance, always warm: conversations are processed in order by an in-memory queue (a Postgres advisory
    # lock would be needed before scaling out), and Meta expects the webhook to answer within seconds.
    scaling {
      min_instance_count = 1
      max_instance_count = 1
    }

    containers {
      image = var.image
      ports {
        container_port = 3000
      }
      resources {
        limits = {
          cpu    = "1"
          memory = "512Mi"
        }
        cpu_idle = false # the reply is sent after the webhook's 200: the CPU must stay allocated
      }

      env {
        name  = "NODE_ENV"
        value = "production"
      }
      env {
        name  = "APP_URL"
        value = var.app_url
      }
      dynamic "env" {
        for_each = google_secret_manager_secret.app
        content {
          name = env.key
          value_source {
            secret_key_ref {
              secret  = env.value.secret_id
              version = "latest"
            }
          }
        }
      }

      startup_probe {
        http_get {
          path = "/api/health"
        }
        initial_delay_seconds = 5
        period_seconds        = 5
        failure_threshold     = 12
      }
      liveness_probe {
        http_get {
          path = "/api/health"
        }
        period_seconds = 30
      }
    }
  }

  depends_on = [google_secret_manager_secret_iam_member.runtime_reads, google_project_iam_member.runtime_sql]
}

# Public: Meta calls the webhook (it authenticates with its signature), staff use the back-office (login page)
resource "google_cloud_run_v2_service_iam_member" "public" {
  name     = google_cloud_run_v2_service.app.name
  location = var.region
  role     = "roles/run.invoker"
  member   = "allUsers"
}

output "service_url" {
  description = "URL to give Meta as the webhook: <url>/api/whatsapp/webhook"
  value       = google_cloud_run_v2_service.app.uri
}

output "runtime_service_account" {
  value = google_service_account.runtime.email
}

# --- Described, not declared ---------------------------------------------------------------------------------
#
# Cloud SQL PostgreSQL 16 (google_sql_database_instance + google_sql_database + google_sql_user):
#   db-f1-micro or db-g1-small, region var.region, private IP on a VPC (google_compute_network +
#   google_service_networking_connection), automated backups and point-in-time recovery on (the database holds
#   the bilans, the prescriptions and the record of every send). Cloud Run reaches it through Direct VPC egress
#   (template.vpc_access) with the runtime account's roles/cloudsql.client; DATABASE_URL in Secret Manager points
#   at the private IP. Depends on sqladmin.googleapis.com.
#
# Migrations: a Cloud Run job (google_cloud_run_v2_job) with the same image, the same service account and the
#   command `node node_modules/prisma/build/index.js migrate deploy`, run by CI before each new revision.
#
# CI identity: a separate service account for GitHub Actions, through Workload Identity Federation
#   (google_iam_workload_identity_pool + provider, restricted to this repository), with
#   roles/artifactregistry.writer on the repository and roles/run.developer on the service, and
#   roles/iam.serviceAccountUser on the runtime account only. No JSON key.
#
# Domain: google_cloud_run_domain_mapping (or a global HTTPS load balancer) for a stable webhook URL.
#
# Monitoring: an uptime check on /api/health and an alert on 5xx from the webhook (google_monitoring_*).
