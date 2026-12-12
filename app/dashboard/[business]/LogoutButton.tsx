'use client';
import { useRouter } from 'next/navigation';

export function LogoutButton({ slug }: { slug: string }) {
  const router = useRouter();
  return (
    <button className="link" onClick={async () => { await fetch(`/api/dashboard/${slug}/logout`, { method: 'POST' }); router.refresh(); }}>
      Log out
    </button>
  );
}
