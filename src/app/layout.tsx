import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "World Data Hub — central global de dados abertos",
  description:
    "Explore indicadores e conjuntos de dados públicos de qualquer país em um globo 3D, com fontes como World Bank, Our World in Data, IMF, OMS, IBGE, Banco Central, Eurostat e OCDE.",
  applicationName: "World Data Hub",
  appleWebApp: { title: "Data Hub", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0b0c0d" },
    { media: "(prefers-color-scheme: light)", color: "#f3f2ee" },
  ],
};

/** Applies the saved theme and accent colour before paint (dark and blue are the defaults). */
const themeScript = `(function(d){try{var t=localStorage.getItem('wdh-theme'),a=localStorage.getItem('wdh-accent');d.dataset.theme=(t==='light'||t==='dark')?t:'dark';d.dataset.accent=(a==='red'||a==='blue')?a:'blue'}catch(e){d.dataset.theme='dark';d.dataset.accent='blue'}})(document.documentElement)`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" data-theme="dark" data-accent="blue" suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable} h-full`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="h-full overflow-hidden">{children}</body>
    </html>
  );
}
