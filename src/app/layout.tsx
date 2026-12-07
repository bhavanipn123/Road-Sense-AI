import type { Metadata } from 'next';
import { Inter, Montserrat, Poppins, Roboto } from 'next/font/google';
import './globals.css';
import { RoleProvider } from '@/context/RoleContext';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';

const inter = Inter({ subsets: ['latin'], weight: ['400'], variable: '--font-inter' });
const montserrat = Montserrat({ subsets: ['latin'], weight: ['600'], variable: '--font-montserrat' });
const poppins = Poppins({ subsets: ['latin'], weight: ['500', '700'], variable: '--font-poppins' });
const roboto = Roboto({ subsets: ['latin'], weight: ['400'], variable: '--font-roboto' });

export const metadata: Metadata = {
  title: 'RoadSense AI — Find and Fix Road Damage',
  description:
    'Report road damage, follow repairs, and help road teams decide what to fix first.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`h-full ${inter.variable} ${montserrat.variable} ${poppins.variable} ${roboto.variable}`}>
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900 antialiased selection:bg-blue-200 selection:text-slate-900">
        <RoleProvider>
          <Navbar />
          <main className="flex-1 flex flex-col">{children}</main>
          <Footer />
        </RoleProvider>
      </body>
    </html>
  );
}
