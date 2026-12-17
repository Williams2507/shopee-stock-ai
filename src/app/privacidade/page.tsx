import { LegalPage } from "@/components/LegalPage";
import { APP_NAME } from "@/lib/brand";

export const metadata = { title: "Política de privacidade" };

export default function Page() {
  return (
    <LegalPage title="Política de privacidade">
      <p><b>Modelo inicial — revise com um advogado antes de publicar.</b></p>
      <h2>Quais dados coletamos</h2>
      <p>
        Dados de cadastro (nome e e-mail) e, mediante sua autorização na Shopee Open Platform, dados da sua loja:
        produtos, pedidos, valores de repasse e desempenho de anúncios. Não coletamos sua senha da Shopee.
      </p>
      <h2>Para que usamos</h2>
      <p>Exclusivamente para calcular e exibir os indicadores do painel {APP_NAME} para você.</p>
      <h2>Compartilhamento</h2>
      <p>Não vendemos nem compartilhamos seus dados. Usamos provedores de infraestrutura (hospedagem e banco de dados) sob contrato.</p>
      <h2>Seus direitos (LGPD)</h2>
      <p>Você pode desconectar a loja a qualquer momento e pedir a exclusão da conta e de todos os dados pelo e-mail de suporte.</p>
    </LegalPage>
  );
}
