import type { Metadata, Viewport } from 'next';
import { Barlow, Barlow_Condensed } from 'next/font/google';
import './globals.css';
import { Navbar } from '@/components/Navbar';

const barlow = Barlow({
  variable: '--font-barlow',
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  display: 'swap',
});

// Condensed cut for headings and figures: a scoreboard voice for stats.
const barlowCondensed = Barlow_Condensed({
  variable: '--font-barlow-condensed',
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'SteamPulse | Game analytics platform',
    template: '%s | SteamPulse',
  },
  description:
    'Steam market analytics: review velocity, publisher performance and genre pricing trends across 11,000+ titles.',
};

export const viewport: Viewport = {
  themeColor: '#15172b',
  colorScheme: 'dark',
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${barlow.variable} ${barlowCondensed.variable}`}>
      <body className="antialiased">
        <a
          href="#content"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-pulse focus:px-4 focus:py-2 focus:font-medium focus:text-ground"
        >
          Skip to content
        </a>
        <Navbar />
        <div id="content">{children}</div>
      </body>
    </html>
  );
}
