import React from 'react';

interface TeamPulseLogoProps {
  className?: string;
  size?: number;
}

export const TeamPulseLogo: React.FC<TeamPulseLogoProps> = ({
  className = 'w-10 h-10',
  size,
}) => {
  return (
    <div
      className={`relative shrink-0 flex items-center justify-center rounded-2xl overflow-hidden shadow-md shadow-stone-900/15 ${className}`}
      style={size ? { width: size, height: size } : undefined}
    >
      <svg
        viewBox="0 0 512 512"
        className="w-full h-full select-none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          {/* Background Satin Squircle Gradient */}
          <radialGradient id="tpBgSatin" cx="45%" cy="40%" r="65%">
            <stop offset="0%" stopColor="#3C3F45" />
            <stop offset="60%" stopColor="#25282D" />
            <stop offset="100%" stopColor="#141619" />
          </radialGradient>

          {/* Outer Chamfer Metallic Rim */}
          <linearGradient id="tpOuterRim" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#BDB7AF" />
            <stop offset="25%" stopColor="#66615B" />
            <stop offset="50%" stopColor="#2B2725" />
            <stop offset="75%" stopColor="#8A827B" />
            <stop offset="100%" stopColor="#4A4540" />
          </linearGradient>

          {/* Inner Dual Metallic Ring (Copper to Emerald) */}
          <linearGradient id="tpInnerDualRing" x1="15%" y1="15%" x2="85%" y2="85%">
            <stop offset="0%" stopColor="#FED7AA" />
            <stop offset="22%" stopColor="#EA580C" />
            <stop offset="45%" stopColor="#C2410C" />
            <stop offset="55%" stopColor="#CA8A04" />
            <stop offset="78%" stopColor="#16A34A" />
            <stop offset="100%" stopColor="#86EFAC" />
          </linearGradient>

          {/* Letter T Metallic Bronze/Copper Gradient */}
          <linearGradient id="tpLetterTGrad" x1="15%" y1="0%" x2="85%" y2="100%">
            <stop offset="0%" stopColor="#FFEDD5" />
            <stop offset="20%" stopColor="#FB923C" />
            <stop offset="50%" stopColor="#EA580C" />
            <stop offset="80%" stopColor="#9A3412" />
            <stop offset="100%" stopColor="#6C260E" />
          </linearGradient>

          {/* Letter P Metallic Emerald/Gold Gradient */}
          <linearGradient id="tpLetterPGrad" x1="10%" y1="0%" x2="90%" y2="100%">
            <stop offset="0%" stopColor="#BBF7D0" />
            <stop offset="25%" stopColor="#4ADE80" />
            <stop offset="55%" stopColor="#16A34A" />
            <stop offset="85%" stopColor="#14532D" />
            <stop offset="100%" stopColor="#052E16" />
          </linearGradient>

          {/* Golden Highlight for Interlocking Accent */}
          <linearGradient id="tpGoldInterlock" x1="0%" y1="0%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="#FED7AA" />
            <stop offset="50%" stopColor="#EAB308" />
            <stop offset="100%" stopColor="#4ADE80" />
          </linearGradient>

          {/* Drop Shadow Filters */}
          <filter id="tpEmblemShadow" x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow dx="0" dy="12" stdDeviation="14" floodColor="#000000" floodOpacity="0.5" />
            <feDropShadow dx="0" dy="4" stdDeviation="6" floodColor="#000000" floodOpacity="0.35" />
          </filter>

          <filter id="tpLetterShadow" x="-15%" y="-15%" width="130%" height="130%">
            <feDropShadow dx="2" dy="8" stdDeviation="8" floodColor="#000000" floodOpacity="0.65" />
            <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#000000" floodOpacity="0.4" />
          </filter>
        </defs>

        {/* Squircle Badge Base */}
        <g filter="url(#tpEmblemShadow)">
          {/* Outer Chamfer Rim */}
          <rect x="24" y="24" width="464" height="464" rx="124" ry="124" fill="url(#tpOuterRim)" />

          {/* Dual Metallic Bevel Ring */}
          <rect
            x="36"
            y="36"
            width="440"
            height="440"
            rx="114"
            ry="114"
            fill="none"
            stroke="url(#tpInnerDualRing)"
            strokeWidth="16"
            strokeOpacity="0.95"
          />

          {/* Inner Dark Satin Textured Plate */}
          <rect x="48" y="48" width="416" height="416" rx="104" ry="104" fill="url(#tpBgSatin)" />

          {/* Subtle Top-Left Lighting Glint */}
          <rect
            x="52"
            y="52"
            width="408"
            height="408"
            rx="100"
            ry="100"
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity="0.12"
            strokeWidth="2"
          />
        </g>

        {/* Interlocking Monogram (T & P) */}
        <g filter="url(#tpLetterShadow)">
          {/* Letter 'T' in lustrous copper/bronze */}
          <path
            d="M 115 150 
               L 285 150 
               C 275 172, 260 182, 240 186 
               L 225 186 
               L 225 330 
               C 225 352, 235 358, 255 362 
               L 255 372 
               L 155 372 
               L 155 362 
               C 175 358, 185 352, 185 330 
               L 185 186 
               L 168 186 
               C 148 182, 132 172, 122 150 Z"
            fill="url(#tpLetterTGrad)"
            stroke="#6C260E"
            strokeWidth="1.5"
          />

          {/* Letter 'T' Highlight Glint on stem */}
          <path d="M 188 186 L 198 186 L 198 332 L 188 328 Z" fill="#FED7AA" opacity="0.32" />

          {/* Letter 'P' in metallic emerald-green interlocking with T */}
          <path
            d="M 235 235 
               C 240 186, 282 155, 338 155 
               C 392 155, 428 192, 428 245 
               C 428 298, 386 340, 328 340 
               L 272 340 
               L 272 334 
               C 294 328, 304 318, 304 296 
               L 304 218 
               C 304 196, 294 186, 272 186 
               L 268 186 
               C 252 202, 244 218, 235 235 Z"
            fill="url(#tpLetterPGrad)"
            stroke="#052E16"
            strokeWidth="1.5"
          />

          {/* Letter 'P' Inner Bowl Depth */}
          <path
            d="M 314 198 
               L 336 198 
               C 368 198, 390 220, 390 246 
               C 390 272, 368 298, 336 298 
               L 314 298 Z"
            fill="url(#tpBgSatin)"
            opacity="0.95"
          />

          {/* Letter 'P' Stem extending downward */}
          <path
            d="M 272 218 
               L 314 218 
               L 314 352 
               C 314 372, 304 382, 282 384 
               L 282 394 
               L 374 394 
               L 374 384 
               C 352 382, 342 372, 342 352 
               L 342 278 
               L 314 278 
               L 272 218 Z"
            fill="url(#tpLetterPGrad)"
          />

          {/* Graceful Connecting Interlock Swash between T and P */}
          <path
            d="M 238 186 
               C 264 198, 286 226, 312 214 
               C 322 204, 302 184, 280 178 
               C 264 176, 248 180, 238 186 Z"
            fill="url(#tpGoldInterlock)"
            opacity="0.92"
          />
        </g>
      </svg>
    </div>
  );
};
