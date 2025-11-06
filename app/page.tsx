import AgentDashboard from "@/app/dashboard/components/agent-dashboard";

export default function HomePage() {
  return (
    <main className="grid-hero relative min-h-screen pb-24">
      <div className="absolute inset-x-0 top-0 -z-10 h-[480px] bg-gradient-to-b from-primary/30 via-primary/10 to-transparent blur-3xl" />
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-12 px-6 pt-16 md:px-10 lg:px-12">
        <AgentDashboard />
      </div>
    </main>
  );
}
