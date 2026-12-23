/** All user-facing UI copy keyed for translation. */
export type BridgeMessages = {
  nav: {
    tagline: string;
    join: string;
    startRoom: string;
    getApp: string;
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
    b1a: string;
    b1b: string;
    b2a: string;
    b2b: string;
    b3a: string;
    b3b: string;
    tagCouples: string;
    tagFamily: string;
    tagWork: string;
    tagRes: string;
    ctaStart: string;
    ctaJoin: string;
    disclaimer: string;
    demoCaption: string;
  };
  features: {
    why: string;
    headline: string;
    intro: string;
    pillars: {
      p1: { title: string; body: string; ask: string; reply: string };
      p2: { title: string; body: string; medLabel: string; medLine: string; tags: string };
      p3: { title: string; body: string; checkTitle: string; checkBody: string };
    };
    flowTitle: string;
    f1a: string;
    f1b: string;
    f2a: string;
    f2b: string;
    f3a: string;
    f3b: string;
    ctaFlow: string;
    spaceTitle: string;
    space1: string;
    space2: string;
    space3: string;
    space4: string;
    workplaceTitle: string;
    wp2a: string;
    wp2bResolution: string;
    wp2c: string;
    wp2dWorkplace: string;
    wp2e: string;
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
  };
  download: {
    title: string;
    intro: string;
    openInBrowser: string;
    ios: string;
    play: string;
    notConfiguredYet: string;
    afterInstalling: string;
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
      soloHeading: string;
      soloBody1: string;
      soloBody2: string;
      /** Use `{n}` and `{cap}` placeholders. */
      partialHeading: string;
      partialBody: string;
      readyHeadingPair: string;
      readyHeadingGroup: string;
      readyBody1: string;
      readyBodyEmphasis: string;
      readyBody2: string;
      inviteTitle: string;
      /** Short directive sentence that tells the creator to share the code now. */
      shareNowBody: string;
      codeLabel: string;
      /** Label above the full tap-to-join URL (the primary share artifact). */
      linkLabel: string;
      /** Reassurance under the link that no install is needed. */
      noInstallNote: string;
      /** Use `{n}` and `{cap}` placeholders. */
      joinedCountSuffix: string;
      copyCode: string;
      completeHeading: string;
      completeBody: string;
      completeWaiting: string;
    };
    readyForMediation: {
      lineBothSides: string;
      lineEveryone: string;
      begin: string;
    };
    /** One-line orientation shown above the shared chat while it's active. */
    sharedSession: {
      endConfirm: string;
      endConfirmYes: string;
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
    };
    summaryBtn: string;
    toast: {
      /** "{name} joined" — use `{name}` placeholder */
      joinedTitle: string;
      /** "{name} is now in their private session" — use `{name}` placeholder */
      joinedBody: string;
      /** Plural when multiple join at once. Use `{names}` placeholder */
      joinedBodyMulti: string;
      dismiss: string;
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
    realityHeader: string;
    sendAsIs: string;
    reviseWithFairness: string;
    addEvidence: string;
    sayMoreClearly: string;
    sayMoreGently: string;
    sayWhatIMean: string;
    fairnessHelpers: string;
    makeFairer: string;
    separateFactFeeling: string;
    addAccountability: string;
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
    intentLabel: string;
    intensityLabel: string;
  };
  sharedThread: {
    you: string;
    heading: string;
    emptyBody: string;
    mediatedTag: string;
    editedTag: string;
    originalTag: string;
    intentLabel: string;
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
};
