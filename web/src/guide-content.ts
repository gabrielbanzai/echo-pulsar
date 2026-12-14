import type { Lang } from './i18n';

export interface GuideContent {
  title: string;
  lead: string;
  contents: string;
  what: { title: string; text: string[]; flow: [string, string, string] };
  send: {
    title: string;
    text: string;
    terminalTitle: string;
    terminalSteps: string[];
    githubTitle: string;
    githubSteps: string[];
    otherTitle: string;
    otherText: string;
    serviceColumn: string;
    whereColumn: string;
    secretColumn: string;
    services: [service: string, where: string, secret: string][];
    yourAddress: string;
    demoSecret: string;
  };
  configure: { title: string; text: string; steps: string[]; button: string };
  read: { title: string; text: string; tabs: [name: string, explanation: string][] };
  replay: { title: string; text: string; steps: string[]; demo: string; local: string };
  signature: { title: string; text: string[]; types: [name: string, who: string][] };
  colors: { title: string; items: [tone: 'ok' | 'warn' | 'fail' | 'signal', text: string][] };
  faq: { title: string; items: [question: string, answer: string][] };
}

const pt: GuideContent = {
  title: 'Como usar o EchoPulsar',
  lead: 'Não precisa saber programar para acompanhar. Vá na ordem.',
  contents: 'Nesta página',
  what: {
    title: 'O que é um webhook',
    text: [
      'É uma campainha entre sistemas. Quando algo acontece em um lugar (um pagamento é aprovado, alguém abre uma tarefa, chega uma mensagem), esse sistema toca a campainha do outro, enviando os detalhes para um endereço na internet.',
      'O problema é que a campainha toca uma vez só e você não vê o que veio. O EchoPulsar é um endereço que anota tudo o que chega, mostra na tela e deixa repetir o toque quando você quiser.',
    ],
    flow: ['Um sistema avisa', 'O EchoPulsar guarda e mostra', 'Você reenvia para o seu app'],
  },
  send: {
    title: 'Passo 1: faça um webhook chegar',
    text: 'Todo webhook precisa de um endereço de destino. O seu está abaixo: copie e cole no sistema que vai avisar. Depois de /hook/… você pode pôr o nome que quiser no final.',
    terminalTitle: 'O jeito mais rápido: pelo terminal',
    terminalSteps: [
      'No Windows, aperte a tecla Windows, digite PowerShell e abra. No Mac ou Linux, abra o Terminal.',
      'Copie o comando abaixo, cole na janela preta e aperte Enter.',
      'Volte para os eventos: o aviso já está na lista.',
    ],
    githubTitle: 'Um exemplo real: GitHub',
    githubSteps: [
      'Abra um repositório seu e vá em Settings → Webhooks → Add webhook.',
      'Cole o seu endereço no campo “Payload URL”.',
      'Em “Content type”, escolha application/json.',
      'Em “Secret”, digite uma senha (a mesma que o EchoPulsar usa para conferir).',
      'Marque “Let me select individual events”, escolha só “Issues” e clique em “Add webhook”.',
      'Abra uma issue no repositório. Ela aparece aqui em poucos segundos.',
    ],
    otherTitle: 'Qualquer outro serviço',
    otherText: 'Funciona com qualquer sistema que envie webhooks. Procure por “webhook” nas configurações dele e cole o seu endereço.',
    serviceColumn: 'Serviço',
    whereColumn: 'Onde colar o endereço',
    secretColumn: 'Senha para conferir',
    services: [
      ['Stripe', 'Developers → Webhooks → Add endpoint', 'Signing secret (whsec_…)'],
      ['Meta (Instagram, WhatsApp)', 'App → Webhooks → Callback URL', 'App Secret'],
      ['Slack', 'Your Apps → Event Subscriptions', 'Signing Secret'],
      ['Shopify', 'Settings → Notifications → Webhooks', 'Chave mostrada na mesma tela'],
      ['GitLab', 'Settings → Webhooks', 'Secret token'],
      ['Asaas', 'Integrações → Webhooks', 'Token de autenticação'],
      ['Mercado Pago e outros', 'Área de webhooks ou notificações', 'A que o serviço informar'],
    ],
    yourAddress: 'Seu endereço',
    demoSecret: 'Senha que esta demo usa para conferir assinaturas (é pública)',
  },
  configure: {
    title: 'Simule o seu sistema',
    text: 'O botão “Configurar recebimento” faz o endereço se comportar como o sistema que você quer testar: exigindo senha, recusando, demorando ou respondendo o que você mandar.',
    steps: [
      'Autenticação: escolha se quem envia precisa de usuário e senha, token ou chave. Sem a credencial certa, o pedido é recusado.',
      'Assinatura: informe a senha do remetente e, se quiser, recuse o que não passar na conferência.',
      'Resposta: escolha o código (200 é sucesso, 500 é erro), o texto devolvido e um atraso.',
      'Salve, envie de novo e veja o resultado. Pedidos recusados também aparecem na lista, com o motivo.',
    ],
    button: 'Abrir a configuração',
  },
  read: {
    title: 'Passo 2: entenda o que chegou',
    text: 'Clique no evento na lista da esquerda. Ele tem quatro abas:',
    tabs: [
      ['Dados', 'O conteúdo do aviso, organizado. Clique nas setas para abrir e fechar as partes.'],
      ['Cabeçalhos', 'Informações extras que viajam junto, como quem enviou e a assinatura.'],
      ['Reenviar', 'Manda o mesmo aviso de novo, do jeito original ou com mudanças.'],
      ['Assinatura', 'Diz se dá para confiar que o aviso veio de quem diz ter vindo.'],
    ],
  },
  replay: {
    title: 'Passo 3: reenvie e compare',
    text: 'É aqui que a ferramenta economiza tempo: em vez de fazer outro pagamento ou abrir outra issue, você repete o aviso já guardado.',
    steps: [
      'Abra a aba Reenviar e clique em “Reenviar agora”. Aparece a resposta de quem recebeu.',
      'Mude algo no conteúdo e reenvie. O EchoPulsar mostra as duas respostas lado a lado e marca o que mudou.',
      'Se o aviso era assinado e você editou, ligue “Assinar de novo”.',
    ],
    demo: 'Nesta demo pública, o reenvio vai só para um app de simulação dentro do próprio servidor. Para reenviar ao seu app de verdade, rode o EchoPulsar no seu computador:',
    local: 'Escreva no campo “Destino” o endereço do seu app, por exemplo http://localhost:3000/webhook.',
  },
  signature: {
    title: 'Assinatura: o que é e quando importa',
    text: [
      'Qualquer pessoa que descubra o seu endereço pode enviar um aviso falso. A assinatura é um lacre feito com uma senha que só você e o remetente conhecem.',
      'Nem todo webhook é assinado, e isso não é erro: ele aparece como “Sem assinatura” e você pode ver e reenviar normalmente.',
    ],
    types: [
      ['HMAC genérico (SHA-1, 256, 512)', 'A maioria dos sistemas'],
      ['GitHub / Meta', 'GitHub, Instagram, WhatsApp'],
      ['Stripe', 'Stripe'],
      ['Slack', 'Slack'],
      ['Shopify', 'Shopify'],
      ['Standard Webhooks', 'Svix, Clerk, Resend e outros'],
      ['Token', 'GitLab, Asaas, Telegram'],
    ],
  },
  colors: {
    title: 'O que as cores significam',
    items: [
      ['ok', 'Verde: quem recebeu aceitou (códigos 200 a 299)'],
      ['warn', 'Amarelo: quem recebeu recusou (400 a 499), ou o aviso veio sem assinatura'],
      ['fail', 'Vermelho: quem recebeu quebrou (500 ou mais), ou a assinatura não confere'],
      ['signal', 'Azul claro: assinatura conferida'],
    ],
  },
  faq: {
    title: 'Dúvidas comuns',
    items: [
      ['Enviei e não apareceu nada.', 'Confira se o endereço colado é exatamente o mostrado aqui, inclusive a parte /hook/… . Na demo, cada navegador tem o seu.'],
      ['A assinatura aparece como inválida.', 'A senha cadastrada no serviço precisa ser a mesma usada aqui. Na aba Assinatura você pode testar outra senha só naquele evento.'],
      ['Meus eventos sumiram.', 'Na demo eles ficam na memória: somem quando o servidor reinicia, e cada visitante guarda os últimos 50.'],
      ['Posso mandar dados reais?', 'Na demo pública, não. Para dados reais, rode no seu computador.'],
    ],
  },
};

const en: GuideContent = {
  title: 'How to use EchoPulsar',
  lead: 'No programming knowledge needed to follow along. Go in order.',
  contents: 'On this page',
  what: {
    title: 'What a webhook is',
    text: [
      'It is a doorbell between systems. When something happens somewhere (a payment is approved, someone opens a task, a message arrives), that system rings another one by sending the details to an internet address.',
      'The bell rings only once and you do not see what came with it. EchoPulsar is an address that writes down everything it receives, shows it, and lets you ring again whenever you want.',
    ],
    flow: ['A system sends a notice', 'EchoPulsar stores and shows it', 'You replay it to your app'],
  },
  send: {
    title: 'Step 1: make a webhook arrive',
    text: 'Every webhook needs a destination address. Yours is below: copy it into the system that will send the notice. After /hook/… you can end it with any name.',
    terminalTitle: 'Fastest way: from a terminal',
    terminalSteps: [
      'On Windows press the Windows key, type PowerShell and open it. On Mac or Linux open Terminal.',
      'Copy the command below, paste it and press Enter.',
      'Go back to the events: it is already in the list.',
    ],
    githubTitle: 'A real example: GitHub',
    githubSteps: [
      'Open one of your repositories and go to Settings → Webhooks → Add webhook.',
      'Paste your address into “Payload URL”.',
      'Set “Content type” to application/json.',
      'Type a password in “Secret” (the same one EchoPulsar uses to check it).',
      'Choose “Let me select individual events”, pick only “Issues” and click “Add webhook”.',
      'Open an issue in the repository. It shows up here within seconds.',
    ],
    otherTitle: 'Any other service',
    otherText: 'It works with anything that sends webhooks. Look for “webhook” in its settings and paste your address.',
    serviceColumn: 'Service',
    whereColumn: 'Where to paste the address',
    secretColumn: 'Secret to check with',
    services: [
      ['Stripe', 'Developers → Webhooks → Add endpoint', 'Signing secret (whsec_…)'],
      ['Meta (Instagram, WhatsApp)', 'App → Webhooks → Callback URL', 'App Secret'],
      ['Slack', 'Your Apps → Event Subscriptions', 'Signing Secret'],
      ['Shopify', 'Settings → Notifications → Webhooks', 'Key shown on the same page'],
      ['GitLab', 'Settings → Webhooks', 'Secret token'],
      ['Asaas', 'Integrações → Webhooks', 'Authentication token'],
      ['Anything else', 'Its webhooks or notifications area', 'Whatever the service gives you'],
    ],
    yourAddress: 'Your address',
    demoSecret: 'Secret this demo checks signatures with (it is public)',
  },
  configure: {
    title: 'Simulate your system',
    text: '“Configure receiving” makes your address behave like the system you want to test: asking for a password, refusing, being slow or answering whatever you choose.',
    steps: [
      'Authentication: decide whether senders need a user and password, a token or a key. Without it the request is refused.',
      'Signature: enter the sender’s secret and, if you want, refuse what does not pass the check.',
      'Answer: choose the status code (200 is success, 500 is an error), the text returned and a delay.',
      'Save, send again and look. Refused requests are listed too, with the reason.',
    ],
    button: 'Open the configuration',
  },
  read: {
    title: 'Step 2: understand what arrived',
    text: 'Click the event in the list on the left. It has four tabs:',
    tabs: [
      ['Payload', 'The content of the notice, laid out. Use the arrows to open and close parts.'],
      ['Headers', 'Extra information that travels with it, such as the sender and the signature.'],
      ['Replay', 'Sends the same notice again, as it was or with changes.'],
      ['Signature', 'Tells whether you can trust it came from who it claims.'],
    ],
  },
  replay: {
    title: 'Step 3: replay and compare',
    text: 'This is where time is saved: instead of paying again or opening another issue, you repeat the stored notice.',
    steps: [
      'Open the Replay tab and press “Replay now”. You see how the receiver answered.',
      'Change something in the body and replay. Both answers appear side by side with the differences marked.',
      'If the notice was signed and you edited it, turn on “Sign again”.',
    ],
    demo: 'On this public demo, replay only goes to a simulated app inside the server. To replay to your real app, run EchoPulsar on your computer:',
    local: 'Type your app’s address in “Destination”, for example http://localhost:3000/webhook.',
  },
  signature: {
    title: 'Signatures: what they are and when they matter',
    text: [
      'Anyone who finds your address can send a fake notice. A signature is a seal made with a password only you and the sender know.',
      'Not every webhook is signed, and that is not an error: it shows as “Unsigned” and you can still read and replay it.',
    ],
    types: [
      ['Generic HMAC (SHA-1, 256, 512)', 'Most systems'],
      ['GitHub / Meta', 'GitHub, Instagram, WhatsApp'],
      ['Stripe', 'Stripe'],
      ['Slack', 'Slack'],
      ['Shopify', 'Shopify'],
      ['Standard Webhooks', 'Svix, Clerk, Resend and others'],
      ['Token', 'GitLab, Asaas, Telegram'],
    ],
  },
  colors: {
    title: 'What the colors mean',
    items: [
      ['ok', 'Green: the receiver accepted it (200 to 299)'],
      ['warn', 'Yellow: the receiver refused it (400 to 499), or the notice is unsigned'],
      ['fail', 'Red: the receiver broke (500 or more), or the signature does not match'],
      ['signal', 'Cyan: signature checked'],
    ],
  },
  faq: {
    title: 'Common questions',
    items: [
      ['I sent it and nothing showed up.', 'Check that the address is exactly the one shown here, including /hook/… . On the demo each browser has its own.'],
      ['The signature shows as invalid.', 'The secret registered in the service must match the one used here. In the Signature tab you can try another secret on that event.'],
      ['My events are gone.', 'On the demo they live in memory: they vanish when the server restarts, and each visitor keeps the last 50.'],
      ['Can I send real data?', 'Not to the public demo. For real data, run it on your computer.'],
    ],
  },
};

export const guideContent: Record<Lang, GuideContent> = { en, pt };
