import { ArrowLeft } from 'iconsax-react';
import Link from 'next/link';
import { Icon } from '~/components/icon';

export function BackLink() {
  return (
    <Link
      href="/patients"
      className="mb-6 inline-flex items-center gap-1.5 text-[13px] text-muted-foreground transition-colors duration-150 ease-out-quint hover:text-foreground"
    >
      <Icon as={ArrowLeft} variant="Linear" size={14} />
      Patients
    </Link>
  );
}
