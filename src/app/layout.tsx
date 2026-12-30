import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Sidebar } from "@/components/layout/Sidebar";
import { AppFooter } from "@/components/layout/AppFooter";
import { AvisosProvider } from "@/components/layout/AvisosContexto";
import { BarraSuperior, type ModuloDaBarra } from "@/components/layout/BarraSuperior";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { ContextHelp } from "@/components/layout/ContextHelp";
import { AvisoIncidentes } from "@/components/incidentes/AvisoIncidentes";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { Toaster } from "@/components/ui/sonner";
import { getModulesForProfile } from "@/config/modules";
import { getCommandGroups, getSidebarGroups } from "@/config/navigation";
import { carregarAvisosDoSinoSeguro } from "@/lib/pendencias/carregar";
import { AVISOS_VAZIOS } from "@/lib/pendencias/tipos";
import { minhasPermissoes } from "@/lib/auth/permissao-efetiva";
import { sessaoAtual, usuarioAtual } from "@/lib/auth/roles";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Kontrol App",
  description: "Custeio de análises, orçamento e controle de estoque do laboratório",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const sessao = await sessaoAtual();
  // perfil, permissões e avisos de uma vez: um atrás do outro atrasava toda tela
  const [usuario, permissoes, avisosIniciais] = sessao
    ? await Promise.all([usuarioAtual(), minhasPermissoes(), carregarAvisosDoSinoSeguro()])
    : [null, null, AVISOS_VAZIOS];
  const perfil =
    usuario && permissoes && !usuario.perfilSemLeitura
      ? { nome: usuario.nome, email: usuario.email, papel: usuario.papel, permissoes }
      : null;

  const sidebarGroups = getSidebarGroups(perfil);
  const commandGroups = getCommandGroups(perfil);
  // barra do topo: os lugares de cada módulo que a pessoa vê; o navegador escolhe o módulo pela rota
  const modulosDaBarra: ModuloDaBarra[] = getModulesForProfile(perfil).map((modulo) => ({
    id: modulo.id,
    label: modulo.label,
    activePaths: modulo.activePaths,
    itens: modulo.children
      .filter((child) => child.showInTopNav !== false)
      .map(({ href, label, desc, icon, ativoTambem }) => ({ href, label, desc, icon, ativoTambem })),
  }));

  return (
    <html
      lang="pt-BR"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body
        suppressHydrationWarning
        className="app-canvas min-h-dvh text-foreground"
      >
        <a href="#conteudo-principal" className="skip-link">
          Ir para o conteúdo principal
        </a>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {sessao ? (
            <AvisosProvider iniciais={avisosIniciais}>
            <div className="flex min-h-dvh flex-col md:flex-row">
              <Sidebar groups={sidebarGroups} perfil={perfil} userEmail={sessao.email} />
              <div className="flex min-w-0 flex-1 flex-col">
                <AvisoIncidentes />
                <BarraSuperior modulos={modulosDaBarra} />
                <div
                  id="conteudo-principal"
                  tabIndex={-1}
                  className="min-w-0 flex-1 outline-none"
                >
                  {usuario?.perfilSemLeitura && (
                    <p role="alert" className="mx-4 mt-3 rounded-md bg-warning-soft px-3 py-2 text-sm text-warning-strong">
                      Não foi possível ler o seu perfil agora, por isso o menu está vazio. Recarregue a página.
                    </p>
                  )}
                  {children}
                </div>
                <AppFooter />
              </div>
              <CommandPalette groups={commandGroups} />
              <ContextHelp />
            </div>
            </AvisosProvider>
          ) : (
            <div id="conteudo-principal" tabIndex={-1} className="outline-none">
              {children}
            </div>
          )}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
