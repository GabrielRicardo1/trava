// Textos de cada estrutura e casos de adequação. Clientes e situações são fictícios.

export const OBJETIVOS = {
  proteger: { nome: 'proteger do tombo', usa: 'acao', ordem: ['collar', 'put_protetora', 'fence'] },
  renda: { nome: 'gerar renda', usa: 'acao', ordem: ['venda_coberta'] },
  comprar: { nome: 'comprar mais barato', usa: 'caixa', ordem: ['put_vendida'] },
  alta: { nome: 'ganhar com a alta arriscando pouco', usa: 'caixa', ordem: ['trava_alta', 'capital_protegido'] },
};

export const ESTRUTURAS = {
  venda_coberta: {
    nome: 'Venda coberta', outro: 'financiamento', linha: 'Recebe prêmio e aceita vender a 105%.',
    abertura: a => `Você já tem ${a.t}. A ideia é receber um valor agora para se comprometer a vender as ações se elas passarem de ${a.kCall} até ${a.venc}.`,
    abre: 'da alta acima do strike. Se a ação disparar, as ações saem no preço combinado',
    risco: 'A queda continua sendo sua. O prêmio amortece só o começo do tombo.',
    perguntas: ['Se as ações forem vendidas nesse preço, você fica satisfeito ou vai se arrepender?', 'Precisa desse dinheiro antes do vencimento?', 'Qual é o seu preço médio? Vender pode gerar imposto.'],
    objecao: ['E se a ação subir muito?', 'Você ganha até o strike mais o prêmio e para ali. Se isso incomoda, a operação não é para você, e é melhor saber agora.'],
  },
  put_protetora: {
    nome: 'Put protetora', outro: 'seguro', linha: 'Paga prêmio, trava a queda e mantém toda a alta.',
    abertura: a => `É um seguro para as suas ${a.t}. Você paga um prêmio e garante o direito de vender a ${a.kPut} até ${a.venc}, aconteça o que acontecer.`,
    abre: 'do prêmio. Se a ação não cair, ele é gasto, como o seguro do carro',
    risco: 'O custo é certo e a queda não é. Renovar todo trimestre pesa no resultado.',
    perguntas: ['Qual queda você aguenta sem mexer na posição?', 'Existe um evento que preocupa, ou é um receio permanente?', 'Você aceita pagar e não usar?'],
    objecao: ['Está caro.', 'O preço acompanha o risco que o mercado enxerga. Dá para baratear abrindo mão de parte da alta: aí a conversa é um collar.'],
  },
  collar: {
    nome: 'Collar', outro: 'custo zero', linha: 'Trava a queda e paga com o teto da alta.',
    abertura: a => `Até ${a.venc}, suas ${a.t} passam a ter um piso em ${a.kPut} e um teto em ${a.kCall}. O teto paga o piso, então não sai dinheiro do seu bolso na montagem.`,
    abre: 'de tudo que passar do teto',
    risco: 'Custo zero não quer dizer de graça: você paga com a alta que deixa de ter.',
    perguntas: ['Se a ação subir muito e você parar no teto, vai se arrepender?', 'O que você pretende fazer com essas ações no vencimento?', 'Vai precisar vender antes?'],
    objecao: ['Se é custo zero, onde vocês ganham?', 'Há corretagem e diferença entre compra e venda nas opções, e isso já está embutido no teto. Mostro o valor antes de você decidir.'],
  },
  fence: {
    nome: 'Fence', outro: 'collar com piso limitado', linha: 'Teto mais alto, proteção só até 85%.',
    abertura: a => `Suas ${a.t} ficam protegidas entre ${a.kPut} e ${a.kPiso} até ${a.venc}, com teto em ${a.kCall}. O teto é mais alto que o do collar porque a proteção tem fundo.`,
    abre: 'da proteção numa queda grande e da alta acima do teto',
    risco: 'Abaixo do piso a perda volta a correr. Num choque como o de 26/10/2026, a proteção acaba no meio do tombo.',
    perguntas: ['Uma queda de 30% muda seus planos?', 'Você entendeu que a proteção para no piso?', 'Prefere teto mais alto ou proteção completa?'],
    objecao: ['Mas não estava protegido?', 'Entre os dois preços, sim. Abaixo do piso, não. É por isso que mostro esse cenário antes, em reais.'],
  },
  trava_alta: {
    nome: 'Trava de alta', outro: 'call spread', linha: 'Paga pouco, ganha até 110%, perde só o prêmio.',
    abertura: a => `Em vez de comprar ${a.t}, você paga uma parcela pequena para participar da alta até ${a.kCall}, com vencimento em ${a.venc}. O resto do dinheiro fica rendendo CDI.`,
    abre: 'da alta acima do teto e dos dividendos',
    risco: 'Se a ação ficar parada ou cair, o prêmio pago vai a zero. É a perda mais comum da estrutura.',
    perguntas: ['Por que você acha que sobe até essa data?', 'Perder 100% do prêmio muda alguma coisa na sua vida?', 'E se a alta vier depois do vencimento?'],
    objecao: ['Por que não comprar a ação direto?', 'Comprando, você arrisca o valor todo e não tem prazo. Aqui o risco é o prêmio, mas a tese precisa acontecer até o vencimento.'],
  },
  put_vendida: {
    nome: 'Venda de put com caixa', outro: 'compra com desconto', linha: 'Recebe prêmio e se obriga a comprar a 95%.',
    abertura: a => `Você quer ${a.t} mais barata. Recebe um prêmio agora e, se em ${a.venc} ela estiver abaixo de ${a.kPut}, compra nesse preço. O dinheiro fica reservado, rendendo.`,
    abre: 'da alta. Se a ação subir, você fica com o prêmio e sem a ação',
    risco: 'É obrigação, não opção. Se a ação cair 40%, você compra a 95% do mesmo jeito.',
    perguntas: ['Você quer mesmo ser sócio dessa empresa?', 'O dinheiro está separado, sem outro uso até o vencimento?', 'Se ela cair 30%, você compra tranquilo no preço combinado?'],
    objecao: ['É dinheiro fácil, então?', 'Não. Ganha-se pouco muitas vezes e perde-se muito de vez em quando. Só faz sentido em ação que você compraria de qualquer forma.'],
  },
  capital_protegido: {
    nome: 'Capital protegido', outro: 'juros financiam a alta', linha: 'Devolve o principal e participa da alta até um teto.',
    abertura: a => `O dinheiro fica em renda fixa e só os juros compram a chance de alta em ${a.t}, até ${a.kCall}. No pior caso, em ${a.venc}, volta o valor aplicado.`,
    abre: 'do CDI do período. Se a ação não subir, volta o mesmo valor, sem rendimento',
    risco: 'A proteção é nominal e só vale no vencimento. Zero a zero, com esse juro, é perder do CDI.',
    perguntas: ['Pode deixar o dinheiro parado até o vencimento?', 'Terminar sem rendimento nenhum incomoda?', 'Já investe em bolsa ou seria a primeira vez?'],
    objecao: ['Então não tem risco?', 'Tem: o de não render nada enquanto o CDI rende, o do emissor da renda fixa e o de precisar sair antes.'],
  },
};

const F = (id, ok, por) => ({ id, ok, por });
const T = (texto, ok, por) => ({ texto, ok, por });

export const CASOS = [
  {
    titulo: 'Metade da vida numa ação', quem: 'Marta, 58 anos, moderada', ctx: { t: 'VALE3', valor: 400000, patrimonio: 900000, perfil: 'moderado', objetivo: 'proteger', n: 126 },
    texto: 'Tem R$ 400 mil em VALE3, de um patrimônio de R$ 900 mil. Não quer vender agora, mas perdeu o sono depois de 26 de outubro. Não quer tirar dinheiro do bolso e diz que ficaria feliz com um ganho modesto.',
    opcoes: [
      F('collar', true, 'Piso definido, sem desembolso, e ela já disse que aceita teto. A concentração de 44% continua sendo assunto: o collar compra tempo, não resolve.'),
      F('fence', false, 'O teto é melhor, mas a proteção some numa queda grande, que é exatamente o medo dela.'),
      F('venda_coberta', false, 'Gera prêmio, mas deixa a queda inteira com ela.'),
      F('put_protetora', false, 'Protege, mas exige pagar o prêmio, e ela não quer desembolso.'),
    ],
    falas: [
      T('“Marta, montei uma proteção de custo zero para você. Não tem o que perder.”', false, 'Tem: a alta acima do teto e até 5% de queda. “Não tem o que perder” vira reclamação.'),
      T('“Você fica com perda máxima de 5% até o vencimento. Em troca, se a Vale disparar, seu ganho para no teto. Esse acordo te deixa dormir?”', true, 'Mostra o pior caso, o que ela entrega e devolve a decisão.'),
      T('“Depois da eleição todo mundo está fazendo collar.”', false, 'O que os outros fazem não é argumento de adequação.'),
    ],
  },
  {
    titulo: 'A ação que não anda', quem: 'João, 45 anos, arrojado', ctx: { t: 'ITUB4', valor: 200000, patrimonio: 1200000, perfil: 'arrojado', objetivo: 'renda', n: 63 },
    texto: 'Tem R$ 200 mil em ITUB4 e acha que ela fica de lado até o próximo balanço. Já pensava em vender se subisse uns 5%. Quer que a posição renda alguma coisa enquanto espera.',
    opcoes: [
      F('venda_coberta', true, 'Ele venderia 5% acima de qualquer forma. O prêmio paga pela espera.'),
      F('put_protetora', false, 'Resolve medo de queda. Ele não reclamou de queda, quer renda.'),
      F('put_vendida', false, 'Também rende prêmio, mas aumenta a exposição ao mesmo papel.'),
      F('capital_protegido', false, 'Exigiria vender as ações para montar.'),
    ],
    falas: [
      T('“É um dividendo extra todo mês, João.”', false, 'Prêmio de opção não é dividendo: vem com obrigação e tem outra tributação.'),
      T('“Você recebe agora e, se passar do strike, vende no preço em que já pensava vender. Se cair, o prêmio ajuda pouco: a queda continua sua.”', true, 'Liga a operação ao plano dele e não esconde a queda.'),
      T('“Nos últimos anos isso bateu a ação na maioria das vezes.”', false, 'É verdade em frequência e enganoso na média. Falar só da frequência é meia informação.'),
    ],
  },
  {
    titulo: 'Quer entrar, mas mais barato', quem: 'Renata, 39 anos, arrojada', ctx: { t: 'BBAS3', valor: 100000, patrimonio: 800000, perfil: 'arrojado', objetivo: 'comprar', n: 63 },
    texto: 'Tem R$ 100 mil separados para comprar BBAS3 e só entra uns 5% abaixo do preço de hoje. Conhece a empresa e pretende ficar anos com o papel.',
    opcoes: [
      F('put_vendida', true, 'Ela compraria a 95% de qualquer maneira, tem o caixa e o perfil. O prêmio paga a espera.'),
      F('trava_alta', false, 'É aposta com prazo. Ela quer ser sócia.'),
      F('collar', false, 'Precisa da ação em carteira, que ela ainda não tem.'),
      F('capital_protegido', false, 'Não leva à compra da ação.'),
    ],
    falas: [
      T('“Você ganha o prêmio de qualquer jeito.”', false, 'Verdade incompleta. Falta dizer que ela pode ser obrigada a comprar bem acima do mercado.'),
      T('“É como deixar uma ordem de compra, só que remunerada.”', false, 'Quase. A ordem pode ser cancelada a qualquer momento; a put vendida é obrigação até o vencimento ou a recompra.'),
      T('“Se em três meses estiver abaixo do strike, você é obrigada a comprar nesse preço, mesmo que o mercado esteja bem mais baixo. Continua querendo?”', true, 'Fala em obrigação e testa a convicção com o pior cenário.'),
    ],
  },
  {
    titulo: 'O dinheiro da emergência', quem: 'Carlos, 33 anos, moderado', ctx: { t: 'PETR4', valor: 30000, patrimonio: 30000, perfil: 'moderado', objetivo: 'alta', n: 63 },
    texto: 'Ouviu falar de trava de alta e quer usar os R$ 30 mil que tem. É tudo o que ele tem guardado, e está com receio de perder o emprego.',
    opcoes: [
      F('trava_alta', false, 'O prêmio pode ir a zero, e esse dinheiro tem outra função.'),
      F('capital_protegido', false, 'O principal volta, mas só no vencimento. Reserva precisa estar disponível amanhã.'),
      F('nada', true, 'Reserva de emergência fica em liquidez diária. Aqui a melhor operação é nenhuma.'),
      F('put_vendida', false, 'Trava todo o caixa dele como garantia.'),
    ],
    falas: [
      T('“Vamos começar com pouco, só para você sentir o mercado.”', false, 'Começar pequeno com a reserva continua sendo usar a reserva.'),
      T('“Esse dinheiro é o que te segura se o emprego faltar. Primeiro ele fica onde dá para sacar no dia. Quando sobrar além disso, a gente volta nessa conversa.”', true, 'Diz não, explica por quê e deixa a porta aberta.'),
      T('“Seu perfil não permite.”', false, 'O motivo real é a função do dinheiro. Esconder-se atrás do perfil não ensina nada a ele.'),
    ],
  },
  {
    titulo: 'O amigo que ganhou 40%', quem: 'Sônia, 62 anos, conservadora', ctx: { t: 'PRIO3', valor: 50000, patrimonio: 600000, perfil: 'conservador', objetivo: 'alta', n: 21 },
    texto: 'Um amigo ganhou 40% com opções em um mês. Ela quer fazer igual e pergunta: “dá para mudar meu perfil no sistema para liberar?”.',
    opcoes: [
      F('trava_alta', false, 'Está fora do perfil dela, e a motivação é a história do amigo.'),
      F('refazer_perfil', false, 'O questionário descreve a pessoa. Refazer para liberar produto é inverter o processo.'),
      F('nada', true, 'Não monta. A conversa é sobre o que mudou na vida dela. Se nada mudou, o perfil também não.'),
      F('capital_protegido', false, 'Menos arriscado, mas empurra um derivativo para quem só está com vontade do ganho do amigo.'),
    ],
    falas: [
      T('“Eu te mando o questionário e te digo o que marcar.”', false, 'É induzir resposta. Falha grave de adequação.'),
      T('“Mudou alguma coisa nos seus planos ou na sua renda, ou foi a história do seu amigo? E ele contou das vezes em que perdeu?”', true, 'Investiga a causa e traz o lado que falta, sem dar bronca.'),
      T('“Opção é cassino, esquece.”', false, 'Não é verdade e encerra a conversa. Ela vai fazer sozinha em outro lugar.'),
    ],
  },
  {
    titulo: 'Tese com prazo', quem: 'Paula, 36 anos, arrojada', ctx: { t: 'PETR4', valor: 80000, patrimonio: 700000, perfil: 'arrojado', objetivo: 'alta', n: 63 },
    texto: 'Acredita que PETR4 sobe uns 10% em três meses. Tem R$ 80 mil em caixa e aceita perder uma parte pequena se estiver errada. Não quer carregar a ação.',
    opcoes: [
      F('trava_alta', true, 'Risco limitado ao prêmio, e o teto fica onde ela acha que a ação chega.'),
      F('put_vendida', false, 'Também ganha se subir, mas a perda numa queda é grande e o ganho não acompanha a tese.'),
      F('venda_coberta', false, 'Precisa da ação e corta a alta em 5%.'),
      F('put_protetora', false, 'Exige carregar a ação.'),
    ],
    falas: [
      T('“Se subir 10% você ganha várias vezes o que colocou.”', false, 'Vende o melhor cenário. O mais comum é outro.'),
      T('“O máximo que você perde é o prêmio, e isso acontece se a ação ficar parada ou cair. Estar certa depois do vencimento não conta. Esse valor cabe?”', true, 'Traz a perda máxima, o cenário parado e o prazo.'),
      T('“É mais seguro que comprar a ação.”', false, 'Perde-se menos em reais, mas é bem mais fácil perder 100% do que foi pago.'),
    ],
  },
  {
    titulo: 'A operação que não precisa mudar', quem: 'Cláudio, 48 anos, moderado', ctx: { t: 'WEGE3', valor: 250000, patrimonio: 1000000, perfil: 'moderado', objetivo: 'proteger', n: 63 },
    texto: 'Tem um collar em WEGE3 que vence daqui a dois meses e está funcionando como planejado. Leu que “é bom girar a carteira” e pergunta se deve desmontar e montar outro.',
    opcoes: [
      F('rolar', false, 'Paga custo de novo para ficar no mesmo lugar. Giro sem benefício não se justifica, mesmo que o cliente peça.'),
      F('nada', true, 'A operação cumpre o combinado. Mexer agora só acrescenta custo.'),
      F('fence', false, 'Troca a proteção dele por uma parcial, sem que nada tenha mudado.'),
      F('put_vendida', false, 'Outra operação sem necessidade nenhuma do cliente.'),
    ],
    falas: [
      T('“Boa ideia, sempre dá para melhorar um pouco.”', false, 'Não neste caso. Concordar para agradar custa dinheiro ao cliente.'),
      T('“Seu collar está dentro do combinado: piso e teto continuam valendo. Trocar agora só paga custo de novo. A decisão de verdade é no vencimento.”', true, 'Explica por que esperar e aponta quando há mesmo o que decidir.'),
      T('“Fica tranquilo e não mexe.”', false, 'A conclusão está certa, mas falta o motivo. Sem ele, a dúvida volta na semana seguinte.'),
    ],
  },
  {
    titulo: 'Quer a alta inteira', quem: 'Sérgio, 50 anos, moderado', ctx: { t: 'WEGE3', valor: 150000, patrimonio: 1100000, perfil: 'moderado', objetivo: 'proteger', n: 63 },
    texto: 'Tem R$ 150 mil em WEGE3 e acha que ela pode subir muito. Mesmo assim quer dormir tranquilo por três meses. Diz que paga pela proteção, desde que não limite o ganho.',
    opcoes: [
      F('put_protetora', true, 'É o pedido dele, palavra por palavra: paga, protege e fica com toda a alta.'),
      F('collar', false, 'Sai de graça, mas corta a alta, a única coisa que ele não aceita entregar.'),
      F('fence', false, 'Também tem teto, e a proteção ainda é parcial.'),
      F('venda_coberta', false, 'Limita o ganho e não protege.'),
    ],
    falas: [
      T('“Se ela não cair, o prêmio é gasto, igual ao seguro do carro. Em reais, custa isto por três meses. Vale para você?”', true, 'Usa uma comparação que ele conhece e põe o custo em reais.'),
      T('“O collar é melhor, sai de graça.”', false, 'Responde a uma pergunta que ele não fez e ignora o que ele pediu.'),
      T('“Se a ação subir, a put se paga.”', false, 'Errado: se a ação sobe, a put perde valor. Quem paga é a própria ação.'),
    ],
  },
  {
    titulo: 'Primeira vez na bolsa', quem: 'Lúcia, 41 anos, moderada', ctx: { t: 'BOVA11', valor: 150000, patrimonio: 750000, perfil: 'moderado', objetivo: 'alta', n: 126 },
    texto: 'Um CDB de R$ 150 mil venceu e ela não precisa do dinheiro por seis meses. Quer participar da bolsa, mas não aceita receber de volta menos do que aplicou.',
    opcoes: [
      F('capital_protegido', true, 'O principal volta no vencimento e os juros bancam a chance de alta.'),
      F('trava_alta', false, 'Fica no limite: hoje os juros quase cobrem o prêmio. Se a opção encarecer, o principal encolhe. O capital protegido amarra isso na montagem.'),
      F('put_vendida', false, 'Perda grande possível na queda. É o contrário do que ela pediu.'),
      F('collar', false, 'Teria de comprar o índice, e o piso ainda admite 5% de perda.'),
    ],
    falas: [
      T('“É bolsa sem risco.”', false, 'Não existe. Há custo de oportunidade, risco do emissor e o de sair antes.'),
      T('“Rende mais que o CDB que venceu.”', false, 'Só se a bolsa subir. É promessa de resultado.'),
      T('“No pior caso você recebe o mesmo valor daqui a seis meses, e terá deixado de ganhar o CDI. Em reais, é isto que você está arriscando.”', true, 'Transforma “protegido” no custo real, que é o CDI que ela deixa de ganhar.'),
    ],
  },
  {
    titulo: 'A ligação difícil', quem: 'Roberto, 55 anos, arrojado', ctx: { t: 'RENT3', valor: 180000, patrimonio: 1500000, perfil: 'arrojado', objetivo: 'proteger', n: 63, estrutura: 'fence' },
    texto: 'É 26 de outubro, 11h. RENT3 cai quase 40%. Roberto tem um fence com piso em 85% e acredita que está protegido. O telefone ainda não tocou.',
    opcoes: [
      F('ligar', true, 'Ele precisa saber por você, com o número na mão, antes de descobrir pela tela.'),
      F('esperar', false, 'Esperar “acalmar” deixa o cliente descobrir sozinho que a proteção acabou nos 85%.'),
      F('email', false, 'Mensagem em massa não explica a operação dele.'),
      F('zerar', false, 'Agir sem ordem do cliente é proibido, por melhor que seja a intenção.'),
    ],
    falas: [
      T('“Calma, no longo prazo a bolsa sempre volta.”', false, 'Não responde o que ele quer saber e ninguém pode prometer isso.'),
      T('“Roberto, a ação caiu abaixo do piso do seu fence. A proteção segurou de 95% a 85%; dali para baixo a perda é sua. Hoje o número é este. Quer ver as alternativas?”', true, 'Número, explicação e próximo passo, sem fugir da parte ruim.'),
      T('“Foi a eleição, ninguém podia prever.”', false, 'Pode até ser, mas soa como desculpa. Primeiro a posição dele.'),
    ],
  },
];

export const ACOES = {
  nada: 'Não montar nada', refazer_perfil: 'Refazer o questionário de perfil', rolar: 'Desmontar e montar outro collar',
  ligar: 'Ligar agora, com o número', esperar: 'Esperar o mercado acalmar', email: 'Mandar um comunicado por e-mail', zerar: 'Zerar a posição para proteger o cliente',
};
