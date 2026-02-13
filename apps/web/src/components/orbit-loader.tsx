'use client';

/**
 * OrbitLoader — branded loading animation
 *
 * Sizes:
 *  - "lg"  → full animation with all rings + particles (full-page loading)
 *  - "md"  → smaller animation with 2 rings + particles (section loading)
 *  - "sm"  → compact single ring + center dot (inline / card loading)
 */

interface OrbitLoaderProps {
  size?: 'sm' | 'md' | 'lg';
  text?: string;
}

export function OrbitLoader({ size = 'lg', text }: OrbitLoaderProps) {
  if (size === 'sm') {
    return (
      <div className="flex flex-col items-center justify-center gap-3">
        <div className="relative w-[48px] h-[48px]">
          <div
            className="orbit-ring-1 absolute top-1/2 left-1/2 w-[44px] h-[44px] rounded-full"
            style={{ border: '2px solid rgba(74,222,128,.15)', borderTopColor: '#4ade80', borderRightColor: '#4ade80', boxShadow: '0 0 10px rgba(74,222,128,.2)' }}
          />
          <div className="orbit-center absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[20px] h-[20px] rounded-full bg-[#1a4d3a]" />
        </div>
        {text && <p className="text-xs text-muted-foreground">{text}</p>}
      </div>
    );
  }

  if (size === 'md') {
    return (
      <div className="flex flex-col items-center justify-center gap-4">
        <div className="relative w-[100px] h-[100px]">
          {/* Pulse */}
          <div className="orbit-pulse-ring absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[36px] h-[36px] rounded-full border-2 border-[#4ade80] opacity-0" />
          <div className="orbit-pulse-ring absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[36px] h-[36px] rounded-full border-2 border-[#4ade80] opacity-0" style={{ animationDelay: '0.7s' }} />

          {/* Rings */}
          <div
            className="orbit-ring-2 absolute top-1/2 left-1/2 w-[80px] h-[80px] rounded-full"
            style={{ border: '2px solid rgba(74,222,128,.1)', borderBottomColor: '#22c55e', borderLeftColor: '#22c55e', boxShadow: '0 0 14px rgba(74,222,128,.15)' }}
          />
          <div
            className="orbit-ring-1 absolute top-1/2 left-1/2 w-[62px] h-[62px] rounded-full"
            style={{ border: '2px solid rgba(74,222,128,.15)', borderTopColor: '#4ade80', borderRightColor: '#4ade80', boxShadow: '0 0 10px rgba(74,222,128,.25)' }}
          />

          {/* Particles */}
          {[0, 1, 2].map((i) => (
            <div
              key={`p${i}`}
              className="orbit-particle-a absolute top-1/2 left-1/2 w-[4px] h-[4px] rounded-full bg-[#4ade80]"
              style={{ animationDelay: `${i * 1}s`, boxShadow: '0 0 10px rgba(74,222,128,1), 0 0 16px rgba(74,222,128,.5)' }}
            />
          ))}

          {/* Center */}
          <div className="orbit-center absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[32px] h-[32px] rounded-full bg-[#1a4d3a] flex items-center justify-center">
            <img
              src="/gruve-logo.svg"
              alt=""
              className="h-[11px]"
              style={{ filter: 'brightness(0) invert(1)' }}
            />
          </div>
        </div>
        {text && <p className="text-sm text-muted-foreground">{text}</p>}
      </div>
    );
  }

  // size === 'lg' — full animation
  return (
    <div className="flex flex-col items-center justify-center gap-5">
      <div className="relative w-[150px] h-[150px]">
        {/* Pulse rings */}
        <div className="orbit-pulse-ring absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[56px] h-[56px] rounded-full border-2 border-[#4ade80] opacity-0" style={{ boxShadow: '0 0 20px rgba(74,222,128,.6)' }} />
        <div className="orbit-pulse-ring absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[56px] h-[56px] rounded-full border-2 border-[#4ade80] opacity-0" style={{ animationDelay: '0.6s' }} />
        <div className="orbit-pulse-ring absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[56px] h-[56px] rounded-full border-2 border-[#4ade80] opacity-0" style={{ animationDelay: '1.2s' }} />

        {/* Spinning rings */}
        <div
          className="orbit-ring-4 absolute top-1/2 left-1/2 w-[132px] h-[132px] rounded-full"
          style={{ border: '1px solid rgba(74,222,128,.08)', borderRightColor: '#4ade80', boxShadow: '0 0 25px rgba(74,222,128,.15)' }}
        />
        <div
          className="orbit-ring-2 absolute top-1/2 left-1/2 w-[114px] h-[114px] rounded-full"
          style={{ border: '2px solid rgba(74,222,128,.1)', borderBottomColor: '#22c55e', borderLeftColor: '#22c55e', boxShadow: '0 0 20px rgba(74,222,128,.2)' }}
        />
        <div
          className="orbit-ring-1 absolute top-1/2 left-1/2 w-[94px] h-[94px] rounded-full"
          style={{ border: '2px solid rgba(74,222,128,.15)', borderTopColor: '#4ade80', borderRightColor: '#4ade80', boxShadow: '0 0 15px rgba(74,222,128,.3)' }}
        />
        <div
          className="orbit-ring-3 absolute top-1/2 left-1/2 w-[76px] h-[76px] rounded-full"
          style={{ border: '2px solid rgba(74,222,128,.2)', borderTopColor: '#10b981', boxShadow: '0 0 12px rgba(74,222,128,.25)' }}
        />

        {/* Orbiting particles */}
        {[0, 1, 2].map((i) => (
          <div
            key={`a${i}`}
            className="orbit-particle-a absolute top-1/2 left-1/2 w-[5px] h-[5px] rounded-full bg-[#4ade80]"
            style={{ animationDelay: `${i * 1}s`, boxShadow: '0 0 12px rgba(74,222,128,1), 0 0 20px rgba(74,222,128,.6)' }}
          />
        ))}
        {[0, 1, 2].map((i) => (
          <div
            key={`b${i}`}
            className="orbit-particle-b absolute top-1/2 left-1/2 w-[4px] h-[4px] rounded-full bg-[#4ade80]"
            style={{ animationDelay: `${i * 1.3}s`, boxShadow: '0 0 12px rgba(74,222,128,1), 0 0 20px rgba(74,222,128,.6)' }}
          />
        ))}
        {[0, 1, 2].map((i) => (
          <div
            key={`c${i}`}
            className="orbit-particle-c absolute top-1/2 left-1/2 w-[3px] h-[3px] rounded-full bg-[#4ade80]"
            style={{ animationDelay: `${i * 1.6}s`, boxShadow: '0 0 10px rgba(74,222,128,1), 0 0 18px rgba(74,222,128,.5)' }}
          />
        ))}

        {/* Center logo */}
        <div className="orbit-center absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[52px] h-[52px] rounded-full bg-[#1a4d3a] flex items-center justify-center">
          <img
            src="/gruve-logo.svg"
            alt=""
            className="h-[18px]"
            style={{ filter: 'brightness(0) invert(1)' }}
          />
        </div>
      </div>
      {text && <p className="text-sm text-muted-foreground">{text}</p>}
    </div>
  );
}
