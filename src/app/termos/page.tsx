import { LegalPage } from "@/components/LegalPage";
import { APP_NAME, TRIAL_DAYS } from "@/lib/brand";

export const metadata = { title: "Termos de uso" };

export default function Page() {
  return (
    <LegalPage title="Termos de uso">
      <p><b>Modelo inicial — revise com um advogado antes de publicar.</b></p>
      <h2>Serviço</h2>
      <p>O {APP_NAME} é um painel de análise para vendedores. Os números dependem dos dados fornecidos pela Shopee e dos custos que você cadastra.</p>
      <h2>Teste e assinatura</h2>
      <p>Novas contas têm {TRIAL_DAYS} dias de teste. Após o período, o acesso depende de assinatura ativa.</p>
      <h2>Responsabilidade</h2>
      <p>Os relatórios são informativos e não substituem a contabilidade oficial da sua empresa.</p>
      <h2>Marcas</h2>
      <p>Shopee é marca de seus respectivos titulares. O {APP_NAME} não é afiliado nem endossado pela Shopee.</p>
    </LegalPage>
  );
}
