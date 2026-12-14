import { createContext, useContext } from 'react';
import type { SignatureStatus } from '../../shared/types';

export type Lang = 'en' | 'pt';

const en = {
  live: 'Live',
  reconnecting: 'Reconnecting…',
  demoBadge: 'Demo · only this browser sees your events',
  guide: 'Guide',
  backToEvents: 'Back to events',
  configure: 'Configure receiving',
  refused: 'Refused',
  refusedBecause: {
    method: 'This address does not accept this HTTP method.',
    auth: 'The sender did not present the right credentials.',
    signature: 'A valid signature is required and this one did not pass.',
  },
  clearAll: 'Clear all',
  clearTitle: 'Delete every event?',
  clearBody: 'All captured webhooks and their replays will be removed. This cannot be undone.',
  clearDemo: 'Only your own events are removed.',
  cancel: 'Cancel',
  confirmClear: 'Yes, delete everything',
  delete: 'Delete event',
  close: 'Close',
  loading: 'Tuning the receiver…',

  events: 'Events',
  searchPlaceholder: 'Search path, headers or payload…',
  filterMethod: 'Filter by HTTP method',
  filterStatus: 'Filter by last replay status',
  filterSignature: 'Filter by signature',
  allMethods: 'Method',
  allStatus: 'Result',
  allSignatures: 'Signature',
  failed: '5xx / failed',
  notReplayed: 'Not replayed',
  noMatches: 'No events match these filters.',
  noEvents: 'Nothing captured yet.',

  signature: {
    valid: 'Signature valid',
    invalid: 'Signature invalid',
    missing: 'Unsigned',
    unconfigured: 'Not checked',
  } satisfies Record<SignatureStatus, string>,
  signatureExplained: {
    valid: 'The sender knows the secret and the content was not changed on the way.',
    invalid: 'Either the secret differs from the sender’s, or the content was changed.',
    missing: 'The request carries no signature header, so its origin cannot be proven.',
    unconfigured: 'There is a signature, but no secret is configured to check it.',
  } satisfies Record<SignatureStatus, string>,

  tabData: 'Payload',
  tabHeaders: 'Headers',
  tabReplay: 'Replay',
  tabSignature: 'Signature',
  received: 'Received',
  size: 'Size',
  lastReplay: 'Last replay',
  never: 'Not replayed yet',
  networkError: 'No response',

  tree: 'Tree',
  raw: 'Raw',
  expandAll: 'Expand all',
  collapseAll: 'Collapse all',
  copy: 'Copy',
  copied: 'Copied',
  emptyBody: 'This request has no body.',
  binaryBody: 'Binary body, shown as base64. It is replayed byte for byte and cannot be edited.',
  items: (count: number) => `${count} ${count === 1 ? 'item' : 'items'}`,
  showMore: (count: number) => `Show ${count} more`,

  query: 'Query parameters',
  headers: 'Headers',
  filterHeaders: 'Filter headers…',

  destination: 'Destination',
  method: 'Method',
  lockedTarget: 'In the demo, replays only go to a simulated app inside the server.',
  body: 'Body',
  editHeaders: 'Edit headers (advanced)',
  headersHint: 'One per line, as name: value',
  formatJson: 'Format JSON',
  reset: 'Restore original',
  resign: 'Sign again with the configured secret',
  resignHint: 'Turn this on after editing the body, or the old signature stops matching.',
  replay: 'Replay now',
  sending: 'Sending…',
  result: 'Response',
  previous: 'Previous',
  current: 'Latest',
  firstReplay: 'First replay. Send again to compare the two responses.',
  bodyChanged: 'The response changed',
  bodySame: 'Same response body',
  truncated: 'Response truncated at 1 MB.',
  invalidHeader: (line: string) => `Invalid header line: "${line}". Use "name: value".`,

  testSecret: 'Test another secret on this event only',
  verify: 'Verify',
  algorithm: 'Preset',
  headerName: 'Header',
  preset: 'Signature preset',
  auto: 'Auto-detect',
  generic: 'Generic HMAC (SHA-1, 256, 512)',
  genericHeader: 'Generic header name',
  secret: 'Signing secret',
  secretSet: 'A secret is set',
  secretKeep: 'Leave empty to keep the current one',
  save: 'Save',
  forget: 'Forget secret',
  saved: 'Saved. The secret is kept in memory only.',

  emptyTitle: 'Waiting for your first webhook',
  selectTitle: 'Pick an event on the left',
  emptyText: 'Anything sent to the address below shows up here instantly.',
  yourAddress: 'Your webhook address',
  trySending: 'To see one arrive now, run this in a terminal (PowerShell, macOS or Linux):',
  openGuide: 'How to use, step by step',
};

export type Dictionary = typeof en;

const pt: Dictionary = {
  live: 'Ao vivo',
  reconnecting: 'Reconectando…',
  demoBadge: 'Demo · só este navegador vê os seus eventos',
  guide: 'Como usar',
  backToEvents: 'Voltar aos eventos',
  configure: 'Configurar recebimento',
  refused: 'Recusado',
  refusedBecause: {
    method: 'Este endereço não aceita esse método HTTP.',
    auth: 'Quem enviou não apresentou a senha ou o token correto.',
    signature: 'Você exige assinatura válida, e esta não passou.',
  },
  clearAll: 'Apagar tudo',
  clearTitle: 'Apagar todos os eventos?',
  clearBody: 'Todos os webhooks capturados e os reenvios serão removidos. Não dá para desfazer.',
  clearDemo: 'Só os seus eventos são removidos.',
  cancel: 'Cancelar',
  confirmClear: 'Sim, apagar tudo',
  delete: 'Apagar evento',
  close: 'Fechar',
  loading: 'Sintonizando o receptor…',

  events: 'Eventos',
  searchPlaceholder: 'Buscar no endereço, cabeçalhos ou dados…',
  filterMethod: 'Filtrar por método HTTP',
  filterStatus: 'Filtrar pelo resultado do último reenvio',
  filterSignature: 'Filtrar pela assinatura',
  allMethods: 'Método',
  allStatus: 'Resultado',
  allSignatures: 'Assinatura',
  failed: '5xx / falhou',
  notReplayed: 'Não reenviado',
  noMatches: 'Nenhum evento passa por esses filtros.',
  noEvents: 'Nada capturado ainda.',

  signature: {
    valid: 'Assinatura válida',
    invalid: 'Assinatura inválida',
    missing: 'Sem assinatura',
    unconfigured: 'Não verificada',
  },
  signatureExplained: {
    valid: 'Quem enviou conhece a senha e o conteúdo não foi alterado no caminho.',
    invalid: 'A senha é diferente da usada por quem enviou, ou o conteúdo foi alterado.',
    missing: 'A requisição não traz assinatura, então não dá para provar de onde veio.',
    unconfigured: 'Existe uma assinatura, mas nenhuma senha foi configurada para conferir.',
  },

  tabData: 'Dados',
  tabHeaders: 'Cabeçalhos',
  tabReplay: 'Reenviar',
  tabSignature: 'Assinatura',
  received: 'Recebido',
  size: 'Tamanho',
  lastReplay: 'Último reenvio',
  never: 'Ainda não reenviado',
  networkError: 'Sem resposta',

  tree: 'Árvore',
  raw: 'Texto puro',
  expandAll: 'Abrir tudo',
  collapseAll: 'Fechar tudo',
  copy: 'Copiar',
  copied: 'Copiado',
  emptyBody: 'Esta requisição não tem corpo.',
  binaryBody: 'Conteúdo binário, mostrado em base64. É reenviado byte a byte e não pode ser editado.',
  items: (count) => `${count} ${count === 1 ? 'item' : 'itens'}`,
  showMore: (count) => `Mostrar mais ${count}`,

  query: 'Parâmetros da URL',
  headers: 'Cabeçalhos',
  filterHeaders: 'Filtrar cabeçalhos…',

  destination: 'Destino',
  method: 'Método',
  lockedTarget: 'Na demo, o reenvio só vai para um app simulado dentro do servidor.',
  body: 'Conteúdo',
  editHeaders: 'Editar cabeçalhos (avançado)',
  headersHint: 'Um por linha, no formato nome: valor',
  formatJson: 'Organizar JSON',
  reset: 'Voltar ao original',
  resign: 'Assinar de novo com a senha configurada',
  resignHint: 'Ligue depois de editar o conteúdo, senão a assinatura antiga deixa de bater.',
  replay: 'Reenviar agora',
  sending: 'Enviando…',
  result: 'Resposta',
  previous: 'Anterior',
  current: 'Agora',
  firstReplay: 'Primeiro reenvio. Envie de novo para comparar as duas respostas.',
  bodyChanged: 'A resposta mudou',
  bodySame: 'A resposta é igual',
  truncated: 'Resposta cortada em 1 MB.',
  invalidHeader: (line) => `Cabeçalho inválido: "${line}". Use "nome: valor".`,

  testSecret: 'Testar outra senha só neste evento',
  verify: 'Verificar',
  algorithm: 'Modelo',
  headerName: 'Cabeçalho',
  preset: 'Modelo de assinatura',
  auto: 'Detectar sozinho',
  generic: 'HMAC genérico (SHA-1, 256, 512)',
  genericHeader: 'Nome do cabeçalho genérico',
  secret: 'Senha da assinatura',
  secretSet: 'Há uma senha configurada',
  secretKeep: 'Deixe vazio para manter a atual',
  save: 'Salvar',
  forget: 'Esquecer senha',
  saved: 'Salvo. A senha fica só na memória.',

  emptyTitle: 'Aguardando o seu primeiro webhook',
  selectTitle: 'Escolha um evento à esquerda',
  emptyText: 'Tudo o que for enviado para o endereço abaixo aparece aqui na hora.',
  yourAddress: 'Seu endereço de webhook',
  trySending: 'Para ver um chegar agora, rode isto num terminal (PowerShell, macOS ou Linux):',
  openGuide: 'Como usar, passo a passo',
};

export const dictionaries: Record<Lang, Dictionary> = { en, pt };

const STORAGE_KEY = 'echo-pulsar:lang';

export function initialLang(): Lang {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === 'en' || stored === 'pt') return stored;
  return navigator.language.toLowerCase().startsWith('pt') ? 'pt' : 'en';
}

export function rememberLang(lang: Lang): void {
  localStorage.setItem(STORAGE_KEY, lang);
  document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'en';
}

export const I18nContext = createContext<{ lang: Lang; t: Dictionary }>({ lang: 'en', t: en });

export const useI18n = () => useContext(I18nContext);
