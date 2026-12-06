import { Redirect } from 'expo-router';

// O plano Gratuito é para sempre: fim do teste não bloqueia mais o app. Esta rota ficou só para links e avisos antigos, que agora levam aos Planos.
export default function TesteTerminou() {
  return <Redirect href="/planos" />;
}
