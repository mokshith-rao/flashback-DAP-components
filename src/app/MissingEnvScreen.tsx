export function MissingEnvScreen() {
  return (
    <div className="flex h-full items-center justify-center">
      <div
        className="mx-6 w-full max-w-[720px] rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur-xl"
        role="alert"
      >
        <div className="text-lg font-semibold tracking-[0.2px]">LifeCanvas needs initial data</div>
        <div className="mt-2.5 leading-relaxed opacity-90">
          <div>
            Set <code>VITE_API_BASE_URL</code> (REST) in <code>.env.local</code> and restart the dev server.
          </div>
          <div className="mt-2.5 opacity-[0.85]">Example: <code>VITE_API_BASE_URL=http://localhost:3000</code></div>
          <div className="mt-3 opacity-90">
            Or for legacy local development, set <code>VITE_WS_URL</code> and run <code>npm run dev:mock</code>.
          </div>
        </div>
      </div>
    </div>
  )
}
