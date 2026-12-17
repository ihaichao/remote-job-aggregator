import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';

export function MemberShell({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="flex min-h-screen flex-col text-ink">
    <SiteHeader />
    <main className="flex-1 bg-gradient-to-b from-peach to-cream px-4 py-10 sm:py-16">
      <div className="mx-auto max-w-md space-y-5 rounded-[22px] border border-line bg-white p-6 shadow-sm sm:p-9">
        <h1 className="text-[26px] font-bold leading-tight tracking-tight">{title}</h1>
        {children}
      </div>
    </main>
    <SiteFooter />
  </div>;
}
