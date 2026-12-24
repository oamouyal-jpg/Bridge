/** All user-facing UI copy keyed for translation. */
export type BridgeMessages = {
  nav: {
    tagline: string;
    join: string;
    startRoom: string;
    share: string;
    demo: string;
  };
  /** The landing page animation. Maya is a woman and Daniel a man, for languages that need it. */
  story: {
    maya: string;
    daniel: string;
    hurtTitle: string;
    hurtMaya: string;
    hurtDaniel: string;
    askTitle: string;
    askPrivate: string;
    askQuestion: string;
    askAnswer: string;
    softenTitle: string;
    softenLabel: string;
    softenText: string;
    hearTitle: string;
    hearDaniel: string;
    hearMaya: string;
    agreeTitle: string;
    agreeOne: string;
    agreeTwo: string;
    agreeBoth: string;
    caption: string;
    play: string;
    pause: string;
  };
  hero: {
    badge: string;
    h1a: string;
    h1b: string;
    lead: string;
    tagCouples: string;
    tagFamily: string;
    tagWork: string;
    ctaStart: string;
    ctaJoin: string;
    disclaimer: string;
    demoCaption: string;
    free: string;
    ctaExample: string;
  };
  features: {
    flowTitle: string;
    f1a: string;
    f1b: string;
    f2a: string;
    f2b: string;
    f3a: string;
    f3b: string;
    workplaceTitle: string;
    workplaceBody: string;
  };
  share: {
    title: string;
    lead: string;
    whatsapp: string;
    facebook: string;
    email: string;
    copyLink: string;
    shareNative: string;
    /** Use `{copy}` where the translated “Copy link” label should appear. */
    instagramHint: string;
    copied: string;
    emailSubject: string;
    nativeTitle: string;
    appBeforeUrl: string;
    appAfterUrl: string;
    invite: {
      hello: string;
      open: string;
      code: string;
      flow: string;
    };
  };
  footer: {
    blurb: string;
    getStarted: string;
    createRoom: string;
    joinCode: string;
    crisis: string;
    photoPrefix: string;
    unsplash: string;
    photoSuffix: string;
  };
  common: {
    backHome: string;
  };
  create: {
    title: string;
    description: string;
    roomTitleLabel: string;
    roomTitlePlaceholder: string;
    displayNameLabel: string;
    displayNamePlaceholder: string;
    contextLabel: string;
    categoryRelationship: string;
    categoryFamily: string;
    categoryFriendship: string;
    categoryWorkplace: string;
    categoryOther: string;
    maxPeopleLabel: string;
    maxPeopleNote: string;
    submit: string;
    submitting: string;
  };
  join: {
    title: string;
    description: string;
    inviteCodeLabel: string;
    inviteCodePlaceholder: string;
    displayNameLabel: string;
    submit: string;
    submitting: string;
    ended: string;
  };
  room: {
    loading: string;
    /** Progress steps shown under the room header. */
    steps: { private: string; shared: string; summary: string };
    noSessionBody1: string;
    noSessionBody2: string;
    noSessionButton: string;
    updatingBanner: string;
    header: {
      yourRoom: string;
      exit: string;
      copyTitle: string;
      copyAriaPrefix: string;
      copied: string;
      copyBlocked: string;
      statusWaiting: string;
      statusIntake: string;
      statusReady: string;
      statusActive: string;
      statusPaused: string;
      statusCompleted: string;
    };
    intake: {
      inviteTitle: string;
      codeLabel: string;
      /** Label above the full tap-to-join URL (the primary share artifact). */
      linkLabel: string;
      /** Use `{n}` and `{cap}` placeholders. */
      joinedCountSuffix: string;
      copyCode: string;
    };
    readyForMediation: {
      begin: string;
    };
    /** One-line orientation shown above the shared chat while it's active. */
    sharedSession: {
      endConfirmNo: string;
      /** e.g. "Shared session" */
      title: string;
      /** Short sentence: everything you write passes through the mediator. */
      subtitle: string;
      /** Toggle label for showing/hiding insights and upgrades. */
      moreOptions: string;
      lessOptions: string;
      /** Shown when the other side hasn't sent anything yet. */
      waitingForOther: string;
    };
    debrief: {
      title: string;
      whatEachSideNeeds: string;
      coreStruggle: string;
      misunderstandings: string;
      bestNextStep: string;
      startNewRoom: string;
      agreed: string;
      oneSided: string;
      stillOpen: string;
    };
    toast: {
      /** "{name} joined" — use `{name}` placeholder */
      joinedTitle: string;
      /** "{name} is now in their private session" — use `{name}` placeholder */
      joinedBody: string;
      /** Plural when multiple join at once. Use `{names}` placeholder */
      joinedBodyMulti: string;
      dismiss: string;
    };
    waiting: {
      title: string;
      body: string;
      readyTitle: string;
      readyAll: string;
      readySome: string;
      who: string;
      ready: string;
      chatting: string;
      left: string;
      freeSeat: string;
      freeSeats: string;
      hostStarts: string;
      alreadyTalking: string;
    };
    end: {
      button: string;
      confirm: string;
      confirmAlone: string;
      ask: string;
      endNow: string;
      asked: string;
      agree: string;
      waiting: string;
      takeBack: string;
      declined: string;
      finishing: string;
    };
    leave: {
      button: string;
      title: string;
      body: string;
      comeBack: string;
      home: string;
      othersLeft: string;
      alone: string;
    };
  };
  intakeChat: {
    header: string;
    privacyNote: string;
    thinking: string;
    placeholder: string;
    send: string;
    sending: string;
  };
  composer: {
    tone: {
      label: string;
      softened: string;
      softenedHint: string;
      direct: string;
      directHint: string;
      honest: string;
      honestHint: string;
    };
    header: string;
    typeOrSpeak: string;
    blurb: string;
    messageBlocked: string;
    draftPlaceholder: string;
    send: string;
    sending: string;
    sayMoreClearly: string;
    sayMoreGently: string;
    sayWhatIMean: string;
    fairnessHelpers: string;
    /** Preview-before-send flow. */
    previewHeader: string;
    previewBlurb: string;
    yourDraftLabel: string;
    mediatedLabel: string;
    editMediated: string;
    sendMediated: string;
    sendOriginal: string;
    sendOriginalConfirm: string;
    cancelPreview: string;
    previewing: string;
    checkAmount: string;
  };
  sharedThread: {
    you: string;
    heading: string;
    emptyBody: string;
    mediatedTag: string;
    editedTag: string;
    originalTag: string;
    readWithContext: string;
    contextLoading: string;
    contextHeading: string;
    contextClose: string;
  };
  voice: {
    idle: string;
    idleShort: string;
    recording: string;
    recordingShort: string;
    transcribing: string;
    startTitle: string;
    stopTitle: string;
    unsupported: string;
    errPermission: string;
    errFailed: string;
    errTooLong: string;
    errEmpty: string;
    listen: string;
    stopListening: string;
    loadingAudio: string;
    listenFailed: string;
  };
  /** In-room side panels: options, guidance, safety, partner status. */
  panels: {
    outcomesTitle: string;
    outcomesFreeBlurb: string;
    outcomesPaidBlurb: string;
    promptResolveTitle: string;
    promptResolveBody: string;
    promptDeescalateTitle: string;
    promptDeescalateBody: string;
    promptStructuredTitle: string;
    promptStructuredBody: string;
    /** {n} = messages remaining */
    messagesLeft: string;
    resolutionHeading: string;
    repair: string;
    boundary: string;
    closure: string;
    prepareMeeting: string;
    /** {n} = credit count */
    credits: string;
    insightHeading: string;
    insightButton: string;
    prepareHeading: string;
    inPerson: string;
    phone: string;
    finalMessage: string;
    plus30: string;
    unlimited: string;
    businessActive: string;
    businessAvailable: string;
    unlockTeam: string;
    recentOutputs: string;
    latestInsight: string;
    guidanceTitle: string;
    guidanceEmpty: string;
    safetyTitle: string;
    safetyLevel: string;
    /** {score}, {time} */
    safetyScore: string;
    safetyGuidance: string;
    partnerUpdate: string;
    partnerOthersDone: string;
    /** {names} = one person's name */
    partnerStillInOne: string;
    /** {names} = comma-separated names */
    partnerStillInMany: string;
    partnerMeDoneOne: string;
    partnerMeDoneMany: string;
    /** {n} = how many more names were left out */
    moreNames: string;
    error: string;
    insightNeedsTwo: string;
  };
  paywall: {
    titles: {
      resolution: string;
      insight: string;
      extend_session: string;
      subscription: string;
      business: string;
      prepare: string;
    };
    blurbs: {
      resolution: string;
      insight: string;
      extend_session: string;
      subscription: string;
      business: string;
      prepare: string;
    };
    /** {price} = formatted price */
    unlockFor: string;
    perMonth: string;
    checkout: string;
    redirecting: string;
    notNow: string;
    footnote: string;
  };
  /** Private ratings, session feedback and the follow-up check-in. */
  feedback: {
    rateQuestion: string;
    helpful: string;
    missed: string;
    rateThanks: string;
    privateNote: string;
    sessionTitle: string;
    starLabel: string;
    commentPlaceholder: string;
    submit: string;
    sending: string;
    sessionThanks: string;
    followUpScheduled: string;
    addToCalendar: string;
    calendarTitle: string;
    calendarBody: string;
    followUpTitle: string;
    followUpBody: string;
    better: string;
    same: string;
    worse: string;
    followUpNotePlaceholder: string;
    followUpThanks: string;
    followUpWorse: string;
    pointsTitle: string;
    pointYes: string;
    pointPartly: string;
    pointNo: string;
    reopenBody: string;
    reopenButton: string;
  };
  /** Bridge's guiding turns in the shared conversation. */
  guide: {
    label: string;
    askingYou: string;
    askingName: string;
    askingEveryone: string;
    hintLabel: string;
    /** {quote} is this person's own sentence, exactly as they typed it. */
    tipQuote: string;
    tipSpecific: string;
    tipListen: string;
    tipPause: string;
    thinking: string;
    answerPlaceholder: string;
    stage1: string;
    stage2: string;
    stage3: string;
    stage4: string;
    stage5: string;
    stepOf: string;
    suggestions: string;
    tipRaise: string;
    askAccount: string;
    askImpact: string;
    askNeed: string;
    askIdea: string;
    askMirror: string;
    askConfirm: string;
    askReact: string;
    askSpecific: string;
    askLoop: string;
    askSlow: string;
    askOpenPoint: string;
    askReopened: string;
    sayPause: string;
    sayDraft: string;
    sayAgreed: string;
    sayPartial: string;
  };
  /** Email sign-in, the sign-in email itself, and "My rooms". */
  account: {
    signIn: string;
    myRooms: string;
    signOut: string;
    signInTitle: string;
    signInBody: string;
    emailLabel: string;
    emailPlaceholder: string;
    sendLink: string;
    sending: string;
    invalidEmail: string;
    checkEmailTitle: string;
    checkEmailBody: string;
    devLinkNote: string;
    useDifferentEmail: string;
    verifyTitle: string;
    verifyBody: string;
    verifyButton: string;
    verifying: string;
    verifyFailed: string;
    emailSubject: string;
    emailHeading: string;
    emailBody: string;
    emailButton: string;
    emailFooter: string;
    roomsTitle: string;
    roomsSignedInAs: string;
    roomsEmpty: string;
    open: string;
    withNames: string;
    waitingForOthers: string;
    startNew: string;
    saveRoomTitle: string;
    saveRoomBody: string;
    saveRoomButton: string;
    roomSaved: string;
    continueCta: string;
    findByEmail: string;
    alreadyIn: string;
    returnButton: string;
    joinAs: string;
    nameTaken: string;
    codeForThem: string;
    deviceNote: string;
    forget: string;
    forgetConfirm: string;
  };
  /** Reminder emails and the reminder on/off setting. */
  reminders: {
    turnSubject: string;
    turnHeading: string;
    turnBody: string;
    readySubject: string;
    readyHeading: string;
    readyBody: string;
    followUpSubject: string;
    followUpHeading: string;
    followUpBody: string;
    openButton: string;
    footer: string;
    turnOffLink: string;
    settingLabel: string;
    settingOn: string;
    settingOff: string;
    turnOn: string;
    turnOff: string;
    offTitle: string;
    offBody: string;
    offButton: string;
    offDone: string;
    offFailed: string;
  };
  /** Private and shared safety support. */
  support: {
    privateTitle: string;
    privateBody: string;
    emergency: string;
    findHelp: string;
    hide: string;
    leaveNow: string;
    sharedTitle: string;
    sharedBody: string;
  };
  /** Consent line, legal links and account deletion. */
  legal: {
    privacy: string;
    terms: string;
    agree: string;
    deleteTitle: string;
    deleteBody: string;
    deleteButton: string;
    deleteConfirm: string;
    cancel: string;
  };
  why: {
    title: string;
    body: string;
  };
  demo: {
    choose: string;
    replay: string;
    finished: string;
    invitation: string;
    privateChat: string;
    sharedChat: string;
    wrote: string;
    willRead: string;
    reworded: string;
    film: {
      title: string;
      open1: string;
      open2: string;
      him1: string;
      himAi: string;
      her1: string;
      herAi: string;
      ready: string;
      opening: string;
      ask1: string;
      raw: string;
      mediated: string;
      her2: string;
      ask2: string;
      her3: string;
      him2: string;
      agreed: string;
      deal: string;
      end1: string;
      end2: string;
      cta: string;
    };
  };
  points: {
    title: string;
    intro: string;
    ifSlips: string;
    accept: string;
    edit: string;
    decline: string;
    youAccepted: string;
    youDeclined: string;
    changeAnswer: string;
    waiting: string;
    final: string;
    open: string;
    changed: string;
    textLabel: string;
    slipLabel: string;
    save: string;
    cancel: string;
    vague: string;
    saveAnyway: string;
    hostile: string;
    stale: string;
    notLegal: string;
    professional: string;
  };
};
