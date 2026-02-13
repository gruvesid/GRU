import { OrbitLoader } from '@/components/orbit-loader';

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex">
      {/* Left branded panel */}
      <div className="hidden lg:flex lg:w-[480px] xl:w-[520px] relative overflow-hidden bg-[#32373c] flex-col justify-between p-10">
        {/* Subtle grid pattern overlay */}
        <div
          className="absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, white 1px, transparent 0)',
            backgroundSize: '32px 32px',
          }}
        />

        {/* Logo top */}
        <div className="relative z-10">
          <img
            src="/gruve-logo.svg"
            alt="Gruve AI"
            className="h-8"
            style={{ filter: 'brightness(0) invert(1)' }}
          />
        </div>

        {/* Center: Orbit animation + text */}
        <div className="relative z-10 flex flex-col items-center">
          <div className="mb-10">
            <OrbitLoader size="lg" />
          </div>

          <h1 className="text-4xl font-bold text-white tracking-tight leading-tight text-center">
            Orbit
          </h1>
          <p className="text-base text-gray-400 mt-3 text-center max-w-xs leading-relaxed">
            Moving in a new direction
          </p>
          <p className="text-sm text-gray-500 mt-2 text-center max-w-xs">
            AI-powered CRM migration from Salesforce to Dynamics 365
          </p>
        </div>

        {/* Bottom */}
        <div className="relative z-10 flex items-center justify-between">
          <p className="text-xs text-gray-500">
            Powered by Gruve AI
          </p>
          <div className="flex items-center gap-2">
            {['bg-blue-400', 'bg-emerald-400', 'bg-amber-400'].map((color, i) => (
              <div
                key={i}
                className={`w-6 h-6 rounded-full ${color} border-2 border-[#32373c] flex items-center justify-center text-[10px] font-medium text-white`}
              >
                {['S', 'D', 'A'][i]}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right form area */}
      <div className="flex-1 flex items-center justify-center bg-gray-50/50 px-6 py-12">
        {children}
      </div>
    </div>
  );
}
