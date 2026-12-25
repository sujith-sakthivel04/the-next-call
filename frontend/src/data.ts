// Invented sample data for the prototype. No real people, banks or numbers.
// `reason` and `events` stand in for what the agents would extract from raw chats and logs.

export type Reason = 'screen_broke' | 'bought_new' | 'lost_abroad' | 'no_new_phone'

export type EventType = 'SIM_CHANGE' | 'NEW_DEVICE' | 'PASSWORD_RESET' | 'NEW_PAYEE' | 'LIMIT_RAISED'

export type Lang = 'en' | 'es' | 'fr' | 'zh'

export const languageName: Record<Lang, string> = { en: 'English', es: 'Spanish', fr: 'French', zh: 'Chinese' }

export const reasonText: Record<Reason, string> = {
  screen_broke: 'Old phone’s screen broke in a fall',
  bought_new: 'Bought a new phone',
  lost_abroad: 'Lost the phone while travelling',
  no_new_phone: 'No change of phone',
}

export const eventText: Record<EventType, string> = {
  SIM_CHANGE: 'SIM changed',
  NEW_DEVICE: 'New phone signed in',
  PASSWORD_RESET: 'Password reset',
  NEW_PAYEE: 'New payee added',
  LIMIT_RAISED: 'Daily limit raised',
}

export interface AccountEvent {
  id: string
  type: EventType
  time: string
  detail: string
}

export interface Message {
  from: 'bank' | 'customer'
  text: string
  english?: string // shown under any non-English message
}

export interface Case {
  id: string
  language: Lang
  reason: Reason
  events: AccountEvent[]
  chat: Message[]
  passedCheck: boolean // answered "yes" to "Is this your new phone?"
  quote: { text: string; english?: string } // the customer's own words for the reason, copied from the chat
}

export interface OpenCase extends Case {
  name: string
  lastActivity: string
}

export interface PastCase extends Case {
  incident: string // two reports of one incident share this and count once
  outcome: 'confirmed' | 'cleared'
  date: string
  title: string
  note: string
  mekoId?: string // the real record id goes here once Meko is connected
}

export const elena: OpenCase = {
  id: 'CASE-4417',
  name: 'Elena',
  language: 'es',
  reason: 'screen_broke',
  passedCheck: true,
  quote: { text: 'se me cayó el teléfono y se rompió la pantalla', english: 'I dropped my phone and the screen broke' },
  lastActivity: '24 Dec, 14:20',
  events: [
    { id: 'E-301', type: 'NEW_DEVICE', time: '24 Dec 13:52', detail: 'First sign-in from this phone' },
    { id: 'E-302', type: 'PASSWORD_RESET', time: '24 Dec 14:03', detail: 'Reset from the new phone' },
    { id: 'E-303', type: 'NEW_PAYEE', time: '24 Dec 14:20', detail: 'First payment not yet sent' },
  ],
  chat: [
    {
      from: 'customer',
      text: 'Hola, se me cayó el teléfono y se rompió la pantalla. Ahora uso otro y necesito entrar.',
      english: 'Hi, I dropped my phone and the screen broke. I’m using another one now and need to get in.',
    },
    { from: 'bank', text: '¿Es este su teléfono nuevo?', english: 'Is this your new phone?' },
    { from: 'customer', text: 'Sí, es el mío.', english: 'Yes, it’s mine.' },
    { from: 'bank', text: 'Gracias, queda verificado.', english: 'Thank you, you are verified.' },
  ],
}

export const daniel: OpenCase = {
  id: 'CASE-4423',
  name: 'Daniel',
  language: 'en',
  reason: 'bought_new',
  passedCheck: true,
  quote: { text: 'I treated myself to a new phone this week' },
  lastActivity: '24 Dec, 11:48',
  events: [
    { id: 'E-411', type: 'NEW_DEVICE', time: '24 Dec 11:15', detail: 'First sign-in from this phone' },
    { id: 'E-412', type: 'PASSWORD_RESET', time: '24 Dec 11:22', detail: 'Reset from the new phone' },
    { id: 'E-413', type: 'NEW_PAYEE', time: '24 Dec 11:48', detail: 'Payee: a furniture shop' },
  ],
  chat: [
    { from: 'customer', text: 'I treated myself to a new phone this week and the app wants me to sign in again.' },
    { from: 'bank', text: 'Is this your new phone?' },
    { from: 'customer', text: 'Yes, it is.' },
    { from: 'bank', text: 'Thank you, you are verified.' },
  ],
}

export const openCases = [elena, daniel]

export const pastCases: PastCase[] = [
  {
    id: 'CASE-2968',
    incident: 'INC-61',
    outcome: 'cleared',
    date: '5 Nov',
    title: 'Rent payee, no new phone',
    note: 'Customer confirmed in branch. Payment was rent to a new landlord.',
    language: 'en',
    reason: 'no_new_phone',
    passedCheck: false,
    quote: { text: 'I moved flats and need to pay my new landlord' },
    events: [{ id: 'E-077', type: 'NEW_PAYEE', time: '4 Nov 09:10', detail: 'Payee: a landlord' }],
    chat: [{ from: 'customer', text: 'I moved flats and need to pay my new landlord.' }],
  },
  {
    id: 'CASE-3105',
    incident: 'INC-68',
    outcome: 'confirmed',
    date: '18 Nov',
    title: 'Takeover, broken screen',
    note: 'USD 2,340 left the account. Customer later said a caller told them to answer yes.',
    language: 'fr',
    reason: 'screen_broke',
    passedCheck: true,
    quote: { text: 'mon portable est tombé et l’écran est fichu', english: 'my mobile fell and the screen is ruined' },
    events: [
      { id: 'E-118', type: 'NEW_DEVICE', time: '17 Nov 18:05', detail: 'First sign-in from this phone' },
      { id: 'E-119', type: 'PASSWORD_RESET', time: '17 Nov 18:19', detail: 'Reset from the new phone' },
      { id: 'E-120', type: 'NEW_PAYEE', time: '17 Nov 18:41', detail: 'USD 2,340 sent' },
    ],
    chat: [
      {
        from: 'customer',
        text: 'Bonjour, mon portable est tombé et l’écran est fichu. J’en ai un autre et je n’arrive pas à me connecter.',
        english: 'Hello, my mobile fell and the screen is ruined. I have another one and can’t sign in.',
      },
      { from: 'bank', text: 'Est-ce bien votre nouveau téléphone ?', english: 'Is this your new phone?' },
      { from: 'customer', text: 'Oui, c’est le mien.', english: 'Yes, it’s mine.' },
    ],
  },
  {
    id: 'CASE-3342',
    incident: 'INC-74',
    outcome: 'confirmed',
    date: '27 Nov',
    title: 'Takeover, phone lost abroad',
    note: 'Phone number was moved to another SIM. USD 4,100 recovered in part.',
    language: 'en',
    reason: 'lost_abroad',
    passedCheck: true,
    quote: { text: 'I lost my phone on a trip' },
    events: [
      { id: 'E-152', type: 'SIM_CHANGE', time: '26 Nov 07:30', detail: 'Number moved' },
      { id: 'E-153', type: 'NEW_DEVICE', time: '26 Nov 07:44', detail: 'First sign-in from this phone' },
      { id: 'E-154', type: 'LIMIT_RAISED', time: '26 Nov 07:58', detail: 'Limit set to USD 5,000' },
    ],
    chat: [{ from: 'customer', text: 'I lost my phone on a trip and I am setting up a replacement.' }],
  },
  {
    id: 'CASE-3587',
    incident: 'INC-82',
    outcome: 'confirmed',
    date: '6 Dec',
    title: 'Takeover, broken screen',
    note: 'USD 1,780 left the account. Customer had been sharing their screen with a stranger.',
    language: 'zh',
    reason: 'screen_broke',
    passedCheck: true,
    quote: { text: '我的手机摔了一下，屏幕碎了', english: 'I dropped my phone and the screen shattered' },
    events: [
      { id: 'E-207', type: 'NEW_DEVICE', time: '5 Dec 20:12', detail: 'First sign-in from this phone' },
      { id: 'E-208', type: 'PASSWORD_RESET', time: '5 Dec 20:25', detail: 'Reset from the new phone' },
      { id: 'E-209', type: 'NEW_PAYEE', time: '5 Dec 20:36', detail: 'USD 1,780 sent' },
    ],
    chat: [
      {
        from: 'customer',
        text: '你好，我的手机摔了一下，屏幕碎了。我换了一部手机，现在登录不了。',
        english: 'Hello, I dropped my phone and the screen shattered. I switched to another phone and now I can’t sign in.',
      },
      { from: 'bank', text: '请问这是您的新手机吗？', english: 'Is this your new phone?' },
      { from: 'customer', text: '是的，是我的。', english: 'Yes, it’s mine.' },
    ],
  },
  {
    id: 'CASE-3790',
    incident: 'INC-90',
    outcome: 'cleared',
    date: '13 Dec',
    title: 'Broken screen, no password reset',
    note: 'Customer showed the damaged phone at a branch. Payee was a repair shop.',
    language: 'en',
    reason: 'screen_broke',
    passedCheck: true,
    quote: { text: 'My screen cracked after a fall' },
    events: [
      { id: 'E-244', type: 'NEW_DEVICE', time: '12 Dec 10:02', detail: 'First sign-in from this phone' },
      { id: 'E-245', type: 'NEW_PAYEE', time: '12 Dec 10:30', detail: 'Payee: a repair shop' },
    ],
    chat: [{ from: 'customer', text: 'My screen cracked after a fall, so I am using my old spare.' }],
  },
]

// What the learning agent drafted. Its support is not listed here: policy.ts works it out
// from whichever memories are switched on.
export const lesson = {
  id: 'LESSON-1',
  drafted: '25 Dec, 09:10',
  approved: '25 Dec, 09:30',
  rechecked: '25 Dec, 09:31',
  mekoId: undefined as string | undefined,
  reason: 'screen_broke' as Reason,
  order: ['NEW_DEVICE', 'PASSWORD_RESET', 'NEW_PAYEE'] as EventType[],
  check: 'Is this your new phone?',
  nextQuestion: 'What model is the new phone, and is it with you now?',
}
