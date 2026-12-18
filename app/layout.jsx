import "./globals.css";

export const metadata = {
  title: "Мой Планировщик22",
  description: "Личный планировщик задач, расписания и привычек",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/planner.svg", apple: "/icon-192.png" },
  appleWebApp: { capable: true, statusBarStyle: "default" },
};

export const viewport = { themeColor: "#173c32" };

export default function Layout({ children }) {
  return <html lang="ru"><body>{children}</body></html>;
}
