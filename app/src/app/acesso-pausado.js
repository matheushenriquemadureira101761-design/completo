import { Redirect } from 'expo-router';

// O plano Gratuito é para sempre: vencimento não bloqueia mais o app (a pessoa volta ao Gratuito). Esta rota ficou só para links e avisos antigos, que agora levam aos Planos.
export default function AcessoPausado() {
  return <Redirect href="/planos" />;
}
