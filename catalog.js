export const services = [
  {
    name: 'Luce',
    icon: 'zap',
    rate: '0,108',
    unit: 'kWh',
    priceUnit: 'kWh',
    title: 'Energia per ogni ora',
    intro:
      'Una tariffa monoraria per chi usa gli elettrodomestici durante la giornata. Se concentri i consumi la sera, confrontala con le fasce orarie.',
    lines: [
      ['Quota fissa', '9,00 €/mese'],
      ['Monoraria', '0,108 €/kWh'],
      ['F1 · ore di punta', '0,125 €/kWh'],
      ['F2 · intermedia', '0,112 €/kWh'],
      ['F3 · notte e festivi', '0,095 €/kWh'],
    ],
    tip: 'Per il confronto somma i kWh delle fasce F1, F2 e F3 riportati nella bolletta.',
  },
  {
    name: 'Gas',
    icon: 'flame',
    rate: '0,395',
    unit: 'Smc',
    priceUnit: 'Smc',
    title: 'Gas naturale e biometano',
    intro:
      'Per il riscaldamento, la cucina e l’acqua calda. Il costo varia con il volume consumato e con la stagione.',
    lines: [
      ['Quota fissa', '8,50 €/mese'],
      ['Materia prima', '0,395 €/Smc'],
      ['Oneri di rete', 'A parte'],
    ],
    tip: 'Il contatore misura metri cubi. Per la stima usa gli Smc della bolletta, già corretti per temperatura e pressione.',
  },
  {
    name: 'Acqua',
    icon: 'droplet',
    rate: '0,610',
    unit: 'm³',
    priceUnit: 'm³',
    title: 'Acqua e depurazione',
    intro:
      'La tariffa cambia per scaglioni. La quota più alta si applica ai soli metri cubi oltre la soglia.',
    lines: [
      ['Quota fissa', '2,10 €/mese'],
      ['Primi 30 m³', '0,610 €/m³'],
      ['Oltre 30 m³', '0,820 €/m³'],
      ['Depurazione', '0,110 €/m³'],
    ],
    tip: 'Un metro cubo corrisponde a 1.000 litri. Per l’autolettura annota le cifre intere del contatore.',
  },
  {
    name: 'Internet',
    icon: 'wifi',
    rate: '19,90',
    unit: 'GB',
    priceUnit: 'mese',
    title: 'Internet per la tua casa',
    intro:
      'Con la FTTH la fibra raggiunge l’abitazione. La FTTC usa il rame nell’ultimo tratto. Dove manca una rete cablata puoi richiedere il satellite.',
    lines: [
      ['Fibra FTTH', '19,90 €/mese'],
      ['Misto rame FTTC', '17,90 €/mese'],
      ['Satellite', '29,90 €/mese'],
      ['Attivazione', 'Gratuita'],
    ],
    tip: 'La tecnologia disponibile dipende dall’indirizzo. La copertura viene verificata in fase di richiesta.',
  },
]
export const plans = [
  [
    'All-In Home Hub',
    'Casa',
    [0, 1, 2, 3],
    'Luce, gas, acqua e internet per la tua abitazione principale.',
    'Una sola richiesta per quattro servizi. Segui separatamente ogni fornitura e scegli la tecnologia internet.',
  ],
  [
    'Under 30 Green Tech',
    'Casa',
    [0, 3],
    'Energia e fibra per studenti e giovani professionisti.',
    'Per chi ha meno di 30 anni. Il piano prevede fibra FTTH fino a 2,5 Gbit/s e uno sconto del 15% sulla componente luce, da confermare in fase di verifica.',
  ],
  [
    'E-Mobility Charge',
    'Casa',
    [0],
    'Ricarica la tua auto a casa nelle ore serali e nei festivi.',
    'La fascia F3 favorisce la ricarica notturna. Richiedi la verifica per una wallbox da 7 kW e controlla la potenza del contatore.',
  ],
  [
    'Senior Smart Life',
    'Casa',
    [0, 1, 2],
    'Tre forniture con prezzi bloccati per chi ha più di 65 anni.',
    'Il piano prevede 36 mesi di prezzo bloccato e assistenza prioritaria. Verifica le componenti incluse nella proposta contrattuale.',
  ],
  [
    'Eco Minimal',
    'Casa',
    [0],
    'Solo luce per il garage o per la seconda casa.',
    'Pensato per consumi saltuari. Confronta il peso delle quote fisse sul tuo consumo annuo prima di scegliere.',
  ],
  [
    'Condominio Smart',
    'Condominio',
    [0, 1, 2],
    'Servizi comuni per ascensori, caldaie e rete idrica.',
    'Per gli amministratori. Prepara i riferimenti dei contatori condominiali e l’indirizzo dello stabile.',
  ],
  [
    'Business EU Grid',
    'Impresa',
    [0, 3],
    'Elettricità e connettività per negozi, studi e uffici.',
    'Richiedi la verifica della potenza trifase e della banda disponibile per pagamenti, chiamate e servizi cloud.',
  ],
  [
    'Enterprise Multi-Site',
    'Impresa',
    [0, 1, 3],
    'Organizza le forniture delle diverse sedi aziendali.',
    'Invia una richiesta per sede per mantenere separati i contatori e i rispettivi dati di monitoraggio.',
  ],
  [
    'Agro-Ecosystems',
    'Impresa',
    [0, 2, 3],
    'Acqua, energia e connettività per le aziende agricole.',
    'Dalle pompe di irrigazione alla gestione dei sensori. Puoi scegliere il satellite per gli impianti in aree rurali.',
  ],
].map(([name, group, items, summary, detail]) => ({ name, group, items, summary, detail }))
export const faq = [
  [
    'Come scelgo l’offerta più adatta?',
    'Recupera una bolletta recente e inserisci i consumi mensili nel simulatore. Confronta le quote fisse e variabili, poi scegli il piano in base ai servizi che usi. La disponibilità dipende dall’indirizzo.',
  ],
  [
    'Quali dati servono per richiedere una fornitura?',
    'Accedi con HorizonID. Tieni a portata di mano i dati dell’intestatario, il codice fiscale o la partita IVA, l’indirizzo e, se li conosci, i riferimenti dei contatori. Dopo l’invio riceverai un numero pratica.',
  ],
  [
    'Dove trovo il POD e il PDR?',
    'Cerca la sezione “Dati della fornitura” in bolletta. Il POD identifica il punto di prelievo della luce e in Italia comincia con IT. Il PDR identifica il punto di riconsegna del gas ed è formato da 14 cifre. Restano uguali anche quando cambi fornitore.',
  ],
  [
    'Come entro nell’area personale?',
    'Usa email e password del tuo HorizonID. Al primo accesso viene generato il tuo codice utente iORE. Lo stesso codice accompagna ogni nuova richiesta. Se non hai ancora un profilo, scegli “Crea HorizonID” nella finestra di accesso.',
  ],
  [
    'Come invio un’autolettura?',
    'Apri Consumi nell’area personale, scegli l’utenza e annota il valore cumulativo mostrato dal contatore. Le autoletture sono separate dai consumi periodici che arrivano dal monitoraggio. Le letture personali non sostituiscono le rilevazioni del distributore.',
  ],
  [
    'A cosa serve una chiave API?',
    'Consente a un dispositivo di inviare consumi per una singola utenza. Quando il collegamento è disponibile, crea la chiave nella sezione Chiavi API. Conservala nel dispositivo e revocala se viene smarrita. Il codice utente da solo non dà accesso ai dati.',
  ],
  [
    'Come segnalo un guasto o una fuga di gas?',
    'Per guasti alla rete usa il pronto intervento del distributore riportato sulla bolletta. Se senti odore di gas, evita fiamme e interruttori, esci e chiama da un luogo sicuro. Per un pericolo immediato in Italia chiama il 112. Le richieste online non sono un canale di emergenza.',
  ],
]
export const network = [
  [
    'Eolico',
    'wind',
    'Il vento della Dobrogea',
    'Le turbine trasformano la forza del vento in elettricità. Nella regione romena della Dobrogea, vicina al Mar Nero, si trova il parco di Fântânele-Cogealac. La produzione varia con la velocità del vento.',
    'energia',
  ],
  [
    'Solare',
    'solar-panel',
    'Il sole sul tetto',
    'Le celle fotovoltaiche producono corrente continua. Un inverter la trasforma in corrente alternata per la casa e la rete. Orientamento, ombra e stagione determinano la produzione disponibile.',
    'casa',
  ],
  [
    'Acqua',
    'waves',
    'Dal bacino alla rete',
    'Nelle centrali idroelettriche, come quelle sul Danubio alle Porte di Ferro, il dislivello muove le turbine. Per l’acqua potabile il percorso è diverso. Captazione, trattamento, controlli e distribuzione precedono l’arrivo al rubinetto.',
    'bacino',
  ],
  [
    'Gas',
    'flame',
    'Dal giacimento al contatore',
    'Il gas del Mar Nero raggiunge la terraferma attraverso condotte. Dopo il trattamento viene immesso nella rete di trasporto. Le cabine di riduzione regolano la pressione per la distribuzione locale.',
    'energia',
  ],
]
export function estimate([kwh, gas, water, line]) {
  return [
    kwh === null ? 0 : 9 + kwh * 0.108,
    gas === null ? 0 : 8.5 + gas * 0.395,
    water === null ? 0 : 2.1 + Math.min(water, 30) * 0.61 + Math.max(0, water - 30) * 0.82 + water * 0.11,
    [0, 19.9, 17.9, 29.9][line],
  ]
}
export const money = (n) => n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })
export const number = (n) => n.toLocaleString('it-IT', { maximumFractionDigits: 4 })
export const icon = (name, size = 21) =>
  `<svg aria-hidden="true" width="${size}" height="${size}" class="icon"><use href="assets/icons.svg#${name}"></use></svg>`
export const escape = (s) =>
  String(s ?? '').replace(
    /[<>"'&]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
