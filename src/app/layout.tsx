import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";

// Every page reads live, private data: nothing is prerendered or cached publicly.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Wishlist Manager",
  description: "Private workspace.",
  robots: { index: false, follow: false, nocache: true },
};

const initScript = `(function(){try{var a=localStorage.getItem('wm-accent');if(a&&/^#[0-9a-f]{6}$/i.test(a)){var n=parseInt(a.slice(1),16),l=[n>>16,(n>>8)&255,n&255].map(function(v){v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)}),s=document.documentElement.style;s.setProperty('--accent',a);s.setProperty('--accent-ink',0.2126*l[0]+0.7152*l[1]+0.0722*l[2]>0.4?'#0c0a09':'#ffffff');}if(localStorage.getItem('wm-rail')==='1')document.documentElement.setAttribute('data-rail','1');}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: initScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
