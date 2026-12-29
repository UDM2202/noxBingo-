import { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useWallet } from '@solana/wallet-adapter-react'
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { useGameReducer } from '../hooks/useGameReducer';
import { useDrawLoop } from '../hooks/useDrawLoop';
import { useMultiplayer } from '../hooks/useMultiplayer';
import HeaderBar from '../components/HeaderBar';
import QuantumCaller from '../components/QuantumCaller';
import DrawnSequence from '../components/DrawnSequence';
import HoloCard from '../components/HoloCard';
import VictoryOverlay from '../components/VictoryOverlay';
import CountdownOverlay from '../components/CountdownOverlay';
import AudioSettings from '../components/AudioSettings';
import { useAudio } from '../hooks/useAudio';
import { useCardCellSize } from '../hooks/useCardCellSize';
import { useAuth } from '../hooks/useAuth';
import { useSolanaContract, getSolUsdPrice } from '../hooks/useSolanaContract';
import { bundleOrenPrice, bundleSolPrice } from '../utils/cardBundles';
import { getLetterForNumber } from '../utils/gameLogic';
import NoxLoader from '../components/NoxLoader';
import { useAppEnv, FARCASTER_WALLET_NAME } from '../appEnv';
import { useWalletProof, walletProofErrorText } from '../hooks/useWalletProof';
import { loadPendingPayment, savePendingPayment, clearPendingPayment, type PendingPayment } from '../utils/pendingPayment';
import { loadSession, markResultSaved } from '../utils/gameSession';
import { useWalletBalances, formatBalance } from '../hooks/useWalletBalances';
import { BUY_OREN_URL } from '../lib/buyOren';
import { loadReferralInfo } from '../lib/referrals';

// Manual daub marks for the game in progress. One entry, replaced by
// the next game, so nothing builds up.
const DAUB_MARKS_KEY = 'noxbingo-daub-marks';
// Wide landscape screens (laptops, desktops) put the caller beside the
// cards; there the cards may also grow bigger.
// Side-by-side layout: any computer with a mouse or trackpad (whatever its
// display scaling or browser zoom), plus large landscape tablets.
const WIDE_SCREEN_QUERY =
  '(min-width: 1024px) and (orientation: landscape), (min-width: 720px) and (orientation: landscape) and (hover: hover) and (pointer: fine)';
const PHONE_QUERY = '(max-width: 767px)';
const WIDE_MAX_CELL = 84;

function loadManualMarks(gameKey: string): Record<string, Set<string>> {
  try {
    const saved = JSON.parse(localStorage.getItem(DAUB_MARKS_KEY) || 'null');
    if (!saved || saved.game !== gameKey || typeof saved.marks !== 'object') return {};
    const marks: Record<string, Set<string>> = {};
    for (const [cardId, cells] of Object.entries(saved.marks)) {
      if (Array.isArray(cells)) marks[cardId] = new Set(cells.filter((c): c is string => typeof c === 'string'));
    }
    return marks;
  } catch {
    return {};
  }
}

function saveManualMarks(gameKey: string, marks: Record<string, Set<string>>) {
  try {
    const plain = Object.fromEntries(Object.entries(marks).map(([id, cells]) => [id, [...cells]]));
    localStorage.setItem(DAUB_MARKS_KEY, JSON.stringify({ game: gameKey, marks: plain }));
  } catch {
    /* storage unavailable: marks just won't survive a reload */
  }
}

function GameRoom() {
  const { roomCode } = useParams<{ roomCode: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const mode = searchParams.get('mode') || 'solo';
  const playerName = searchParams.get('name') || 'Player';
  const maxPlayers = parseInt(searchParams.get('maxPlayers') || '6', 10);
  // A free multiplayer room: no payment, no prizes, open to guests.
  const freeRequested = searchParams.get('free') === '1';

  // A seat this browser still holds for THIS page's game: the same room
  // code in the URL, or a solo game still in progress. When there is one,
  // the page takes it back instead of creating or joining a new room.
  const [resumeSession] = useState(() => {
    const session = loadSession();
    if (!session) return null;
    if (roomCode && roomCode !== 'new' && session.roomCode === roomCode.toUpperCase()) return session;
    if (mode === 'solo' && session.mode === 'solo' && !session.finished && (!roomCode || roomCode === 'new')) return session;
    return null;
  });

  const { state: soloState, dispatch, deployCards } = useGameReducer();
  const multi = useMultiplayer({ resumeSession });
  const { publicKey, connect, connecting, wallet, wallets, select } = useWallet();
  // Decided by WHERE the app is running (set once in App.tsx), not by the
  // URL. Inside Farcaster every room page uses the Farcaster wallet, and
  // the normal multi-wallet picker is never shown.
  const isFarcasterMiniApp = useAppEnv() === 'miniapp';
  // The Farcaster wallet only appears in this list when Farcaster has a
  // Solana wallet to offer for this account.
  const farcasterWallet = wallets.find(w => w.adapter.name === FARCASTER_WALLET_NAME);

  async function handleMiniAppConnect() {
    if (!farcasterWallet) return;
    try {
      if (wallet?.adapter.name !== FARCASTER_WALLET_NAME) {
        // Selecting is enough: autoConnect in App.tsx connects as soon as
        // the selection lands. Calling connect() in the same tap would run
        // before the selection exists and fail with WalletNotSelectedError.
        select(farcasterWallet.adapter.name);
        return;
      }
      await connect();
    } catch (err) {
      // The on-screen message comes from the wallet error banner in
      // App.tsx, so it isn't repeated here.
      console.error('Farcaster wallet connect failed:', err);
    }
  }
  const { signChallenge } = useWalletProof();
  const { payEntryFee, payEntryFeeSol } = useSolanaContract();
  const walletBalances = useWalletBalances();
  const [payingFee, setPayingFee] = useState(false);
  const [feeError, setFeeError] = useState<string | null>(null);
  const [selectedBundleId, setSelectedBundleId] = useState<string>('single');
  const [selectedCurrency, setSelectedCurrency] = useState<'OREN' | 'SOL'>('OREN');
  const [solUsdPrice, setSolUsdPrice] = useState<number | null>(null);
  const [solPriceError, setSolPriceError] = useState<string | null>(null);

  const [showVictory, setShowVictory] = useState(false);
  const [showAudioSettings, setShowAudioSettings] = useState(false);
  const [victoryPhase, setVictoryPhase] = useState<'winning-cell' | 'card-scale' | 'caller-freeze' | 'overlay' | null>(null);
  const victoryTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const { play, speakNumber, soundEnabled, toggleSound, voicePreset, changeVoice, previewVoice } = useAudio();
  const { saveGameResult, user: authUser, loading: authLoading } = useAuth();
  // "Play as Guest" = solo while signed out: a free practice game, no
  // wallet, no payment, no prizes. The server makes the final call (it
  // sends multi.practice), this just keeps the payment screen from showing.
  const isGuestSolo = mode === 'solo' && !authLoading && !authUser;
  const isFreeRoom = mode !== 'solo' && (freeRequested || multi.practice);
  const isPractice = multi.practice || isGuestSolo || isFreeRoom;

  const prevDrawIndex = useRef(-1);
  const prevPhase = useRef(soloState.phase);
  const hasPlayedGameStart = useRef(false);
  const hasConnected = useRef(false);
  const hasAutoStartedSolo = useRef(false);

  // Solo now goes through the exact same server-authoritative room
  // machinery as multiplayer — real wallet connect, real bundle
  // payment, server-driven ball draw, real payout on a win. The old
  // client-only free version (useGameReducer driving everything
  // locally) is no longer used for 'solo' — its branches below simply
  // won't fire anymore since isMultiplayer is now true for this mode.
  const isMultiplayer = mode === 'create' || mode === 'join' || mode === 'solo';
  // NOX points: read from the same place the lobby reads them, so both
  // screens show the same number.
  const [balance, setBalance] = useState(() => {
    try {
      const saved = localStorage.getItem('noxbingo-balance');
      const value = saved ? parseInt(saved, 10) : NaN;
      return Number.isFinite(value) ? value : 1000;
    } catch {
      return 1000;
    }
  });


  const [isHost] = useState(mode === 'create' || mode === 'solo');
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const myPlayerId = useRef<string | null>(null);

  useEffect(() => {
    if (
      isMultiplayer && multi.error && multi.phase === 'idle' && multi.roomCode === null && hasConnected.current &&
      // A dropped connection or a seat being restored isn't a removal.
      !multi.resuming && multi.connectionStatus === 'connected'
    ) {
      // roomCode/phase getting reset alongside an error message means
      // we were removed (kicked or wallet-timed-out), not just a
      // normal in-room error — bounce back to the home screen.
      const timer = setTimeout(() => navigate('/'), 2500);
      return () => clearTimeout(timer);
    }
  }, [isMultiplayer, multi.error, multi.phase, multi.roomCode, navigate]);

  function requestRoom() {
    hasConnected.current = true;
    const wallet = publicKey?.toBase58() || null;
    // useMultiplayer queues the message until the socket is genuinely
    // open, so there's no need for an artificial delay here — firing
    // immediately just means the room code appears as soon as the
    // server actually responds.
    if (mode === 'create') {
      multi.createRoom(playerName, wallet, maxPlayers, false, freeRequested);
    } else if (mode === 'solo') {
      multi.createRoom(playerName, wallet, 1, true);
    } else if (mode === 'join' && roomCode && roomCode !== 'new') {
      multi.joinRoom(roomCode, playerName, wallet, freeRequested);
    }
  }

  useEffect(() => {
    if (isMultiplayer && !hasConnected.current) {
      if (resumeSession) {
        // Taking back a held seat (after a reload). If that fails, the
        // effect further down falls back to creating or joining.
        hasConnected.current = true;
        return;
      }
      requestRoom();
    }
  }, [isMultiplayer, mode, roomCode, playerName, publicKey]);

  // Keep the room code in the URL, so a reload finds this game's stored
  // seat (games created from /room/new would otherwise create a new room).
  useEffect(() => {
    if (!isMultiplayer || !multi.roomCode || !location.pathname.startsWith('/room/')) return;
    if (roomCode?.toUpperCase() === multi.roomCode) return;
    navigate('/room/' + multi.roomCode + location.search, { replace: true });
  }, [isMultiplayer, multi.roomCode]);

  // If the wallet connects after the room's already been created/joined,
  // push the address up once it lands — needed so the server knows
  // where to send a payout if this player wins.
  // The server only accepts a wallet that has signed its one-time
  // challenge, which proves the player controls it (otherwise anyone could
  // name someone else's wallet and claim their on-chain payment).
  const [walletProofError, setWalletProofError] = useState<string | null>(null);
  const [verifyingWallet, setVerifyingWallet] = useState(false);
  const [verifiedSigningAddress, setVerifiedSigningAddress] = useState<string | null>(null);
  const syncedWalletKey = useRef<string | null>(null);

  async function verifyWallet() {
    if (!publicKey || !multi.walletChallenge) return;
    setVerifyingWallet(true);
    setWalletProofError(null);
    try {
      const proof = await signChallenge(multi.walletChallenge);
      setVerifiedSigningAddress(proof.address);
      multi.setWallet(proof.address, proof.signature);
    } catch (err) {
      console.error('Wallet verification failed:', err);
      // Show the wallet's own reason (shortened). Inside Farcaster there is
      // no console to check on a phone, so this is the only way to see why
      // a signature request failed.
      setWalletProofError(walletProofErrorText(err, 'Tap "Verify wallet" to try again.'));
    } finally {
      setVerifyingWallet(false);
    }
  }

  useEffect(() => {
    if (!isMultiplayer || isPractice || !publicKey || !multi.playerId || !multi.walletChallenge) return;
    const key = publicKey.toBase58();
    if (syncedWalletKey.current === key) return;
    syncedWalletKey.current = key;
    void verifyWallet();
  }, [isMultiplayer, isPractice, publicKey, multi.playerId, multi.walletChallenge]);

  // The seat couldn't be taken back: start over the normal way. A saved
  // payment still shows in the new room, so it can be confirmed there.
  const [seatNotice, setSeatNotice] = useState<string | null>(null);
  const handledResumeFailure = useRef<typeof multi.resumeFailed>(null);
  useEffect(() => {
    if (!isMultiplayer || !multi.resumeFailed || handledResumeFailure.current === multi.resumeFailed) return;
    handledResumeFailure.current = multi.resumeFailed;
    if (multi.resumeFailed.reason === 'expired' && !multi.resumeFailed.roomStarted) {
      setSeatNotice('You were away too long and your seat was released.');
    }
    // The new connection has no wallet attached yet, so verify again.
    syncedWalletKey.current = null;
    setVerifiedSigningAddress(null);
    requestRoom();
  }, [isMultiplayer, multi.resumeFailed]);

  useEffect(() => {
    if (!isMultiplayer && roomCode === 'new') {
      dispatch({ type: 'START_COUNTDOWN' });
    }
  }, [isMultiplayer, roomCode, dispatch]);

  useEffect(() => {
    if (isMultiplayer) return;
    if (soloState.phase === 'countdown' && soloState.countdownValue > 0) {
      const timer = setTimeout(() => dispatch({ type: 'TICK_COUNTDOWN' }), 1000);
      return () => clearTimeout(timer);
    }
    if (soloState.phase === 'countdown' && soloState.countdownValue === 0) {
      deployCards();
    }
  }, [isMultiplayer, soloState.phase, soloState.countdownValue, deployCards, dispatch]);

  useDrawLoop(
    (isMultiplayer ? 'countdown' : soloState.phase) ,
    soloState.currentDrawIndex,
    soloState.drawSequence.length,
    dispatch
  );

  const phase = (isMultiplayer ? multi.phase : soloState.phase) ;
  const cards = isMultiplayer ? multi.cards : soloState.cards;
  // Sizes the bingo cells so the cards fit the screen (see the hook).
  // Laptops and desktops get a side-by-side layout (see the game view).
  const [isWideScreen, setIsWideScreen] = useState(() =>
    typeof window.matchMedia === 'function' && window.matchMedia(WIDE_SCREEN_QUERY).matches
  );
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(WIDE_SCREEN_QUERY);
    const onChange = () => setIsWideScreen(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  const [isPhone, setIsPhone] = useState(() =>
    typeof window.matchMedia === 'function' && window.matchMedia(PHONE_QUERY).matches
  );
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(PHONE_QUERY);
    const onChange = () => setIsPhone(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  // Phones with more than one card show one card at a time, swiped
  // sideways, so each card can be full size without scrolling the page.
  const swipeCards = isPhone && !isWideScreen && cards.length > 1;
  const { ref: cardRowRef, cell: cardCell, maxRowWidth: cardRowMaxWidth } = useCardCellSize(swipeCards ? 1 : cards.length, isWideScreen ? WIDE_MAX_CELL : undefined);
  const cardScrollerRef = useRef<HTMLDivElement | null>(null);
  const setCardRow = useCallback((node: HTMLDivElement | null) => {
    cardRowRef(node);
    cardScrollerRef.current = node;
  }, [cardRowRef]);
  const [activeCard, setActiveCard] = useState(0);
  function showCard(index: number) {
    const scroller = cardScrollerRef.current;
    if (scroller) scroller.scrollTo({ left: index * scroller.clientWidth, behavior: 'smooth' });
  }
  function onCardsScroll() {
    const scroller = cardScrollerRef.current;
    if (!scroller || scroller.clientWidth === 0) return;
    const index = Math.round(scroller.scrollLeft / scroller.clientWidth);
    setActiveCard(prev => (prev === index ? prev : index));
  }

  // Daubing: 'auto' marks every called number; 'manual' lets the player
  // tap called numbers themselves. Display only: the server still spots
  // the win either way. The choice is remembered on this device.
  const [daubMode, setDaubMode] = useState<'auto' | 'manual'>(() => {
    try {
      return localStorage.getItem('noxbingo-daub-mode') === 'manual' ? 'manual' : 'auto';
    } catch {
      return 'auto';
    }
  });
  // Cells the player has tapped, per card id, as "row-col". Saved for
  // the current game only (room + card ids), so a reload or reconnect
  // mid-game keeps them and a new game starts clean.
  const [manualMarks, setManualMarks] = useState<Record<string, Set<string>>>({});
  const marksGameKey = (multi.roomCode ?? '') + '|' + cards.map(c => c.id).join(',');
  useEffect(() => {
    setManualMarks(loadManualMarks(marksGameKey));
  }, [marksGameKey]);

  function chooseDaubMode(next: 'auto' | 'manual') {
    setDaubMode(next);
    try {
      localStorage.setItem('noxbingo-daub-mode', next);
    } catch {
      /* storage unavailable: the choice just isn't remembered */
    }
  }
  const currentBall = isMultiplayer
    ? multi.currentBall
    : soloState.currentDrawIndex >= 0
      ? soloState.drawSequence[soloState.currentDrawIndex]
      : null;
  const drawnBalls = isMultiplayer
    ? multi.drawnBalls
    : soloState.drawSequence.slice(0, soloState.currentDrawIndex + 1);
  const winningCardIndex = isMultiplayer
    ? (multi.winningPlayerId === multi.playerId ? multi.cardIndex : null)
    : soloState.winningCardIndex;
  // Every one of this player's cards whose NOX number was drawn. Each
  // earns its own bonus.
  const bonusCardIndexes = isMultiplayer
    ? multi.myBonusCardIndexes
    : soloState.bonusWinner !== null ? [soloState.bonusWinner] : [];
  const noxBonusPerHit = isMultiplayer ? multi.noxBonusDisplay : 25;
  const totalBonusAmount = noxBonusPerHit * bonusCardIndexes.length;
  const isMultiplayerWinner = isMultiplayer && multi.winningPlayerId === multi.playerId;
  const isMultiplayerLoser = isMultiplayer && multi.winningPlayerId !== null && multi.winningPlayerId !== '' && multi.winningPlayerId !== multi.playerId;
  const winnerName = isMultiplayer ? multi.winningPlayerName : null;
  // Swipe to the winning card when someone wins.
  useEffect(() => {
    if (!swipeCards || winningCardIndex === null) return;
    const scroller = cardScrollerRef.current;
    if (scroller) scroller.scrollTo({ left: winningCardIndex * scroller.clientWidth, behavior: 'smooth' });
  }, [swipeCards, winningCardIndex]);
  const isNearMiss = false;
  if (isMultiplayer && multi.playerId && !myPlayerId.current) {
    myPlayerId.current = multi.playerId;
  }
  const meInRoom = multi.players.find(p => p.id === (myPlayerId.current || multi.playerId));
  // Verified when the server holds either the connected address or, inside
  // Farcaster, the address Farcaster actually signed with.
  const walletVerified = !!publicKey && !!meInRoom?.walletAddress && (
    meInRoom.walletAddress === publicKey.toBase58() ||
    meInRoom.walletAddress === verifiedSigningAddress
  );
  const displayRoomCode = isMultiplayer ? multi.roomCode : soloState.roomCode || roomCode || '------';

  useEffect(() => {
    if (phase === 'countdown' && soloState.countdownValue > 0 && soloState.countdownValue <= 3) {
      play('countdown');
    }
  }, [phase, soloState.countdownValue, play]);

  useEffect(() => {
    if (phase === 'playing' && !hasPlayedGameStart.current && cards.length > 0) {
      hasPlayedGameStart.current = true;
      // A game being restored after a reconnect already started.
      if (!multi.restored) play('gameStart');
    }
    if (phase !== 'playing') hasPlayedGameStart.current = false;
  }, [phase, cards.length, play]);

  useEffect(() => {
    if (phase === 'playing' && currentBall !== null) {
      if (currentBall !== prevDrawIndex.current) {
        prevDrawIndex.current = currentBall as number;
        // Balls replayed while restoring a seat were already drawn; only
        // call the ones that arrive live.
        if (isMultiplayer && drawnBalls.length <= multi.replayBallCount) return;
        play('ballDraw');
        const letter = getLetterForNumber(currentBall as number);
        setTimeout(() => speakNumber(letter, currentBall as number), 300);
      }
    } else {
      prevDrawIndex.current = -1;
    }
  }, [phase, currentBall, play, speakNumber]);

  useEffect(() => {
    // Once per room: a resume replays game_over, which must not award
    // anything a second time.
    const resultKey = isMultiplayer ? multi.roomCode : null;
    if (phase === 'finished' && prevPhase.current !== 'finished' && (!resultKey || markResultSaved(resultKey))) {
      const hasWin = winningCardIndex !== null || bonusCardIndexes.length > 0;
      if (hasWin) {
      play('win');
      let won = 0;
      if (winningCardIndex !== null) {
        won += 100;
        saveGameResult('win', 100, displayRoomCode || 'solo', mode);
      }
      if (bonusCardIndexes.length > 0) {
        won += totalBonusAmount;
        saveGameResult('bonus', totalBonusAmount, displayRoomCode || 'solo', mode);
      }
      updateBalance(won);
    } else if (phase === 'finished') {
      saveGameResult('loss', 0, displayRoomCode || 'solo', mode);
    }
    }
    prevPhase.current = phase;
  }, [phase, winningCardIndex, bonusCardIndexes.length, play]);

  useEffect(() => {
    if (phase === 'finished' && !showVictory) {
      const hasWin = winningCardIndex !== null || bonusCardIndexes.length > 0;
      if (hasWin) {
        setVictoryPhase('winning-cell');
        victoryTimerRef.current = setTimeout(() => setVictoryPhase('card-scale'), 400);
        victoryTimerRef.current = setTimeout(() => setVictoryPhase('caller-freeze'), 800);
        victoryTimerRef.current = setTimeout(() => {
          setVictoryPhase('overlay');
          setShowVictory(true);
        }, 1200);
      } else {
        victoryTimerRef.current = setTimeout(() => setShowVictory(true), 600);
      }
    }
    return () => { if (victoryTimerRef.current) clearTimeout(victoryTimerRef.current); };
  }, [phase, winningCardIndex, bonusCardIndexes.length, showVictory]);

  // Paid games: if the share result hasn't arrived a few seconds after the
  // game ends (the connection may have dropped), ask the server again.
  const needsShareResult = isMultiplayer && !isPractice && phase === 'finished' && !multi.shareResult;
  const requestShareResult = multi.requestShareResult;
  useEffect(() => {
    if (!needsShareResult) return;
    const timers = [4000, 10000, 20000].map(ms => setTimeout(requestShareResult, ms));
    return () => timers.forEach(clearTimeout);
  }, [needsShareResult, requestShareResult]);

  function updateBalance(amount: number) {
    const newBal = balance + amount;
    setBalance(newBal);
    localStorage.setItem('noxbingo-balance', String(newBal));
  }
  function handlePlayAgain() {
    setShowVictory(false);
    setVictoryPhase(null);
    if (isMultiplayer) {
      multi.leaveRoom();
      navigate('/');
    } else {
      dispatch({ type: 'START_COUNTDOWN' });
    }
  }

  function handleBackToLobby() {
    if (phase === 'playing') {
      setShowLeaveConfirm(true);
      return;
    }
    if (isMultiplayer) multi.leaveRoom();
    navigate('/');
  }

  function confirmLeave() {
    setShowLeaveConfirm(false);
    if (isMultiplayer) multi.leaveRoom();
    navigate('/');
  }

  function handleStartGame() {
    multi.startGame();
  }

  // Solo has no one else to wait on, so once the lone player's payment
  // is confirmed there's no reason to make them click Start themselves
  // — fire it automatically the moment they're ready.
  useEffect(() => {
    if (mode !== 'solo' || hasAutoStartedSolo.current) return;
    const me = multi.players.find(p => p.id === (myPlayerId.current || multi.playerId));
    if ((multi.practice || (me?.walletAddress && me.paidEntryFee)) && multi.phase === 'lobby') {
      hasAutoStartedSolo.current = true;
      multi.startGame();
    }
  }, [mode, multi.players, multi.phase, multi.playerId, multi.practice]);

  // Fetch a live SOL price whenever SOL is selected, so the quote
  // shown before signing is accurate — the server re-fetches this
  // itself at verification time regardless, this is purely display.
  useEffect(() => {
    if (selectedCurrency !== 'SOL') return;
    let cancelled = false;
    setSolPriceError(null);
    getSolUsdPrice()
      .then(price => { if (!cancelled) setSolUsdPrice(price); })
      .catch(() => { if (!cancelled) setSolPriceError('Could not fetch a live SOL price right now.'); });
    return () => { cancelled = true; };
  }, [selectedCurrency, selectedBundleId]);

  // True from sending a payment for checking until the server answers.
  const [checkingPayment, setCheckingPayment] = useState(false);
  useEffect(() => {
    if (checkingPayment && (multi.entryFeeError || meInRoom?.paidEntryFee)) setCheckingPayment(false);
  }, [checkingPayment, multi.entryFeeError, meInRoom?.paidEntryFee]);
  useEffect(() => {
    // Never leave the button stuck if the server doesn't answer at all.
    if (!checkingPayment) return;
    const timer = window.setTimeout(() => {
      setCheckingPayment(false);
      setFeeError('No answer from the server yet. Your payment is saved, so tap Confirm my payment to try again.');
    }, 30000);
    return () => window.clearTimeout(timer);
  }, [checkingPayment]);

  // Re-sends an already-made payment for checking. Never charges again.
  function handleResubmitPendingPayment() {
    if (!pendingPayment || checkingPayment) return;
    setFeeError(null);
    setCheckingPayment(true);
    multi.submitEntryFee(pendingPayment.signature, pendingPayment.bundleId, pendingPayment.currency);
    void walletBalances.refresh();
  }

  // Lets the player abandon a saved payment and pay fresh. Kept behind a
  // confirm because it means paying again.
  function handleDiscardPendingPayment() {
    if (!pendingPayment) return;
    const ok = window.confirm(
      `You already paid ${pendingPayment.amount.toFixed(pendingPayment.currency === 'SOL' ? 5 : 2)} ${pendingPayment.currency}. ` +
      'Paying again will charge you again. Only do this if support has told you to. Continue?'
    );
    if (!ok) return;
    clearPendingPayment(pendingPayment.wallet);
    setPendingPayment(null);
  }

  // The saved, not-yet-confirmed payment for the connected wallet, if any.
  const [pendingPayment, setPendingPayment] = useState<PendingPayment | null>(null);
  useEffect(() => {
    setPendingPayment(publicKey ? loadPendingPayment(publicKey.toBase58()) : null);
  }, [publicKey]);

  // Free games earned through invites (signed-in solo games only).
  const [freeGames, setFreeGames] = useState(0);
  const [usingFreeGame, setUsingFreeGame] = useState(false);
  const freeGameRoom = (multi.isSolo ?? mode === 'solo') && !!authUser && !multi.practice && !!multi.roomCode;
  useEffect(() => {
    if (!freeGameRoom) return;
    let cancelled = false;
    void loadReferralInfo().then(info => {
      if (!cancelled && info) setFreeGames(info.enabled ? info.freeGames : 0);
    });
    return () => {
      cancelled = true;
    };
  }, [freeGameRoom, multi.roomCode]);
  // Waiting for the server's answer (an error lets the player try again).
  const startingFreeGame = usingFreeGame && !meInRoom?.paidEntryFee && !multi.entryFeeError;

  // Once the server confirms the entry, the saved payment is done with.
  useEffect(() => {
    if (pendingPayment && meInRoom?.paidEntryFee) {
      clearPendingPayment(pendingPayment.wallet);
      setPendingPayment(null);
    }
  }, [pendingPayment, meInRoom?.paidEntryFee]);

  // The server only accepts a transaction once. If it says this one was
  // already used, it can't be retried here; support has to sort it out.
  useEffect(() => {
    if (pendingPayment && multi.entryFeeError && /already been used/i.test(multi.entryFeeError)) {
      clearPendingPayment(pendingPayment.wallet);
      setPendingPayment(null);
      setFeeError(
        `That payment was already used for an entry. If you weren't placed in a game, contact support with this transaction: ${pendingPayment.signature}`
      );
    }
  }, [pendingPayment, multi.entryFeeError]);

  // Balances change once an entry is confirmed or a prize lands.
  useEffect(() => {
    if (meInRoom?.paidEntryFee || multi.payoutSignature) void walletBalances.refresh();
  }, [meInRoom?.paidEntryFee, multi.payoutSignature]);

  // NOX comes from the same place the lobby reads it.
  const noxBalance = (() => {
    try {
      const saved = localStorage.getItem('noxbingo-balance');
      return saved ? parseInt(saved, 10) : 1000;
    } catch {
      return null;
    }
  })();

  // Price of the selected bundle in the selected currency (null while a
  // SOL quote is still loading), and whether the wallet can cover it.
  const selectedBundle = multi.bundles.find(b => b.id === selectedBundleId);
  const selectedPrice = !selectedBundle
    ? null
    : selectedCurrency === 'OREN'
      ? bundleOrenPrice(selectedBundle, multi.orenToGbpRate)
      : solUsdPrice ? bundleSolPrice(selectedBundle, multi.gbpToUsdtRate, solUsdPrice) : null;
  const selectedBalance = selectedCurrency === 'OREN' ? walletBalances.oren : walletBalances.sol;
  const notEnoughBalance = selectedPrice !== null && selectedBalance !== null && selectedBalance < selectedPrice;
  const isSoloRoom = multi.isSolo ?? mode === 'solo';

  const balanceRow = (
    <p style={{ color: '#8B8BD4', fontSize: '12px', fontFamily: 'monospace', textAlign: 'center' }}>
      {formatBalance(walletBalances.oren, 2)} OREN · {formatBalance(walletBalances.sol, 3)} SOL · {formatBalance(noxBalance, 0)} NOX
    </p>
  );

  async function handlePayEntryFee() {
    // A payment that already went through must be re-checked, not repeated.
    if (pendingPayment) {
      handleResubmitPendingPayment();
      return;
    }
    const bundle = multi.bundles.find(b => b.id === selectedBundleId);
    if (!bundle || !publicKey) return;
    setFeeError(null);
    setPayingFee(true);
    try {
      let signature: string;
      let amount: number;
      if (selectedCurrency === 'OREN') {
        amount = bundleOrenPrice(bundle, multi.orenToGbpRate);
        signature = await payEntryFee(amount);
      } else {
        if (!solUsdPrice) {
          setFeeError('Still fetching a live SOL price — try again in a moment.');
          return;
        }
        amount = bundleSolPrice(bundle, multi.gbpToUsdtRate, solUsdPrice);
        signature = await payEntryFeeSol(amount);
      }
      // Save the payment BEFORE asking the server to check it, so a failed
      // check can be retried with this same transaction.
      const pending: PendingPayment = {
        wallet: publicKey.toBase58(),
        signature,
        bundleId: bundle.id,
        bundleLabel: bundle.label,
        currency: selectedCurrency,
        amount,
        createdAt: Date.now(),
      };
      savePendingPayment(pending);
      setPendingPayment(pending);
      setCheckingPayment(true);
      multi.submitEntryFee(signature, bundle.id, selectedCurrency);
      void walletBalances.refresh();
    } catch (err) {
      // Log the wallet/RPC's own error text for diagnosis, but keep it
      // off the screen — players only see the friendly message.
      console.error('payEntryFee failed:', err);
      setFeeError(
        selectedCurrency === 'OREN'
          ? 'Payment failed or was rejected. Check your OREN balance and try again.'
          : 'Payment failed or was rejected. Check your SOL balance and try again.'
      );
    } finally {
      setPayingFee(false);
    }
  }

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <AnimatePresence>
        {phase === 'countdown' && <CountdownOverlay value={soloState.countdownValue} />}
      </AnimatePresence>

      <HeaderBar
        roomCode={displayRoomCode || '------'}
        ballsDrawn={drawnBalls.length}
        totalBalls={75}
        isLive={phase === 'playing'}
        isNearMiss={isNearMiss}
        soundEnabled={soundEnabled}
        onToggleSound={toggleSound}
        onOpenSettings={() => setShowAudioSettings(true)}
        onBackToLobby={handleBackToLobby}
        balance={balance}
      />

      {isMultiplayer && (multi.sessionReplaced || multi.resuming || (multi.roomCode && multi.connectionStatus !== 'connected')) && (
        <div
          role="status"
          style={{ position: 'fixed', top: '48px', left: 0, right: 0, zIndex: 40, display: 'flex', justifyContent: 'center', padding: '0 16px', pointerEvents: 'none' }}
        >
          <p style={{
            color: multi.sessionReplaced ? '#FF6464' : '#FFD700',
            fontSize: '13px',
            fontWeight: 600,
            textAlign: 'center',
            background: 'rgba(11,11,69,0.92)',
            border: multi.sessionReplaced ? '1px solid rgba(255,100,100,0.35)' : '1px solid rgba(255,215,0,0.35)',
            borderRadius: '8px',
            padding: '8px 16px',
          }}>
            {multi.sessionReplaced
              ? multi.error
              : multi.roomCode && multi.connectionStatus !== 'connected'
                ? 'Reconnecting… your seat is held.'
                : 'Restoring your game…'}
          </p>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 pb-4" style={{ paddingTop: '12px' }}>
        {isMultiplayer && phase === 'lobby' && (
          <div className="flex flex-col items-center justify-center min-h-[400px] gap-6">
            <p className="text-[#8B8BD4] text-xl">Room: {multi.roomCode}</p>
            {multi.jackpotEnabled && multi.jackpotAmountOren > 0 && (
              <p style={{ color: '#FFD700', fontSize: '13px', fontWeight: 700, background: 'rgba(255,215,0,0.08)', border: '1px solid rgba(255,215,0,0.3)', borderRadius: '8px', padding: '8px 16px' }}>
                {'💰'} Jackpot: {multi.jackpotAmountOren.toLocaleString(undefined, { maximumFractionDigits: 0 })} OREN
              </p>
            )}
            {seatNotice && (
              <p style={{ color: '#FFD700', fontSize: '13px', textAlign: 'center', maxWidth: '300px', background: 'rgba(255,215,0,0.08)', border: '1px solid rgba(255,215,0,0.25)', borderRadius: '8px', padding: '8px 16px' }}>
                {seatNotice}
              </p>
            )}
            {multi.hostChangeNotice && (
              <p style={{ color: '#FFD700', fontSize: '13px', background: 'rgba(255,215,0,0.08)', border: '1px solid rgba(255,215,0,0.25)', borderRadius: '8px', padding: '8px 16px' }}>
                {multi.hostChangeNotice}
              </p>
            )}
            <p style={{ color: '#5C5C9E', fontSize: '13px' }}>
              {multi.players.length} of {multi.maxPlayers} players
            </p>
            <div className="flex flex-col gap-2 items-center">
              <p className="text-[#5C5C9E] text-sm uppercase tracking-wider">Players</p>
              {multi.players.map(p => (
                <p key={p.id} className="text-white text-lg flex items-center gap-2">
                  {p.name} {p.id === (myPlayerId.current || multi.playerId) ? '(You)' : ''}
                  {p.connected === false && (
                    <span style={{ color: '#8B8BD4', fontSize: '12px' }}>(reconnecting…)</span>
                  )}
                  {!isPractice && !p.walletAddress && (
                    <span style={{ color: '#5C5C9E', fontSize: '12px' }}>(no wallet)</span>
                  )}
                  {!isPractice && p.walletAddress && !p.paidEntryFee && (
                    <span style={{ color: '#FFD700', fontSize: '12px' }}>(unpaid)</span>
                  )}
                  {p.paidEntryFee && (
                    <span style={{ color: '#00E5FF', fontSize: '12px' }}>
                      ({p.cardCount} card{p.cardCount === 1 ? '' : 's'})
                    </span>
                  )}
                  {isHost && p.id !== (myPlayerId.current || multi.playerId) && (
                    <button
                      onClick={() => multi.removePlayer(p.id)}
                      style={{ fontSize: '11px', color: '#FF6464', background: 'rgba(255,100,100,0.1)', border: '1px solid rgba(255,100,100,0.3)', borderRadius: '6px', padding: '2px 8px', cursor: 'pointer' }}
                    >
                      Remove
                    </button>
                  )}
                </p>
              ))}
            </div>

            {isFreeRoom && (
              <div className="flex flex-col items-center gap-2">
                <p style={{ color: '#00E5FF', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.12em', fontWeight: 700 }}>
                  Free room
                </p>
                <p style={{ color: '#8B8BD4', fontSize: '13px', textAlign: 'center', maxWidth: '300px' }}>
                  No wallet and no payment needed, and no prizes. Share the room code {multi.roomCode} so friends can join.
                </p>
              </div>
            )}

            {isPractice && !isFreeRoom && (
              <div className="flex flex-col items-center gap-2">
                <p style={{ color: '#00E5FF', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.12em', fontWeight: 700 }}>
                  Free practice game
                </p>
                <p style={{ color: '#8B8BD4', fontSize: '13px', textAlign: 'center', maxWidth: '300px' }}>
                  No wallet and no payment needed. Practice games have no prizes. Sign in to play for OREN.
                </p>
              </div>
            )}

            {!isPractice && (<>
            <div className="flex flex-col items-center gap-2">
              {isFarcasterMiniApp ? (
                !publicKey && (
                  <>
                    <motion.button
                      onClick={handleMiniAppConnect}
                      disabled={connecting || !farcasterWallet}
                      style={{
                        padding: '12px 32px',
                        fontSize: '15px',
                        fontWeight: 700,
                        backgroundColor: 'rgba(0,229,255,0.1)',
                        border: '1px solid rgba(0,229,255,0.4)',
                        borderRadius: '10px',
                        color: '#00E5FF',
                        cursor: connecting ? 'wait' : farcasterWallet ? 'pointer' : 'not-allowed',
                        opacity: connecting || !farcasterWallet ? 0.6 : 1,
                      }}
                    >
                      {connecting ? 'Connecting…' : 'Connect Farcaster wallet'}
                    </motion.button>
                    {!farcasterWallet && (
                      <p style={{ color: '#FF6464', fontSize: '12px', textAlign: 'center', maxWidth: '260px' }}>
                        Farcaster hasn't provided a Solana wallet for this account. Open the Wallet tab in Farcaster to set up Solana, then reopen NoxBingo.
                      </p>
                    )}
                  </>
                )
              ) : (
                <WalletMultiButton />
              )}
              {!publicKey && (
                <p style={{ color: '#8B8BD4', fontSize: '12px', textAlign: 'center', maxWidth: '260px' }}>
                  Connect a Solana wallet to play. You'll be removed from the room if you don't connect within 90 seconds.
                </p>
              )}
            </div>

            {publicKey && !walletVerified && (
              <div className="flex flex-col items-center gap-2">
                <p style={{ color: '#8B8BD4', fontSize: '13px', textAlign: 'center', maxWidth: '280px' }}>
                  Verify that this wallet is yours. Your wallet will ask you to sign a message. It is free and does not move any funds.
                </p>
                <motion.button
                  onClick={verifyWallet}
                  disabled={verifyingWallet || !multi.walletChallenge}
                  style={{
                    padding: '10px 28px',
                    fontSize: '14px',
                    fontWeight: 700,
                    backgroundColor: 'rgba(0,229,255,0.1)',
                    border: '1px solid rgba(0,229,255,0.4)',
                    borderRadius: '10px',
                    color: '#00E5FF',
                    cursor: verifyingWallet ? 'wait' : 'pointer',
                    opacity: verifyingWallet ? 0.6 : 1,
                  }}
                >
                  {verifyingWallet ? 'Waiting for wallet…' : 'Verify wallet'}
                </motion.button>
                {walletProofError && (
                  <p style={{ color: '#FF6464', fontSize: '12px', textAlign: 'center', maxWidth: '280px' }}>{walletProofError}</p>
                )}              </div>
            )}

            {publicKey && walletVerified && !(multi.players.find(p => p.id === (myPlayerId.current || multi.playerId))?.paidEntryFee) && (
              <div className="flex flex-col items-center gap-3">
                {pendingPayment ? (
                  <>
                    <p style={{ color: '#5C5C9E', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                      Payment received
                    </p>
                    {balanceRow}
                    <p style={{ color: '#8B8BD4', fontSize: '13px', textAlign: 'center', maxWidth: '290px' }}>
                      You already paid{' '}
                      <span style={{ color: '#FFD700', fontWeight: 700 }}>
                        {pendingPayment.amount.toFixed(pendingPayment.currency === 'SOL' ? 5 : 2)} {pendingPayment.currency}
                      </span>{' '}
                      for {pendingPayment.bundleLabel}. Tap below to confirm it. You won't be charged again.
                    </p>
                    <motion.button
                      onClick={handleResubmitPendingPayment}
                      disabled={checkingPayment}
                      style={{
                        opacity: checkingPayment ? 0.6 : 1,
                        padding: '12px 32px',
                        fontSize: '15px',
                        fontWeight: 700,
                        letterSpacing: '0.05em',
                        backgroundColor: 'rgba(0,229,255,0.1)',
                        border: '1px solid rgba(0,229,255,0.4)',
                        borderRadius: '10px',
                        color: '#00E5FF',
                        cursor: checkingPayment ? 'wait' : 'pointer',
                      }}
                      whileHover={{ scale: checkingPayment ? 1 : 1.03 }}
                      whileTap={{ scale: checkingPayment ? 1 : 0.97 }}
                    >
                      {checkingPayment ? 'Checking your payment…' : 'Confirm my payment'}
                    </motion.button>
                    {(feeError || multi.entryFeeError) && (
                      <p style={{ color: '#FF6464', fontSize: '12px', textAlign: 'center', maxWidth: '280px', wordBreak: 'break-word' }}>
                        {feeError || multi.entryFeeError}
                      </p>
                    )}
                    <button
                      onClick={handleDiscardPendingPayment}
                      style={{ background: 'none', border: 'none', color: '#5C5C9E', fontSize: '11px', textDecoration: 'underline', cursor: 'pointer' }}
                    >
                      Make a new payment instead
                    </button>
                  </>
                ) : (<>
                <p style={{ color: '#5C5C9E', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                  Choose your cards
                </p>
                {balanceRow}
                {multi.regionalPricing === 'NG' && (
                  <p style={{ color: '#00E5FF', fontSize: '12px', textAlign: 'center' }}>
                    🇳🇬 Nigeria price applied
                  </p>
                )}
                {freeGames > 0 && isSoloRoom && (
                  <motion.button
                    onClick={() => {
                      setUsingFreeGame(true);
                      multi.enterFreeGame();
                    }}
                    disabled={startingFreeGame}
                    style={{
                      padding: '10px 24px',
                      fontSize: '14px',
                      fontWeight: 700,
                      borderRadius: '10px',
                      border: '1px solid rgba(0,229,255,0.5)',
                      background: 'rgba(0,229,255,0.1)',
                      color: '#00E5FF',
                      cursor: startingFreeGame ? 'wait' : 'pointer',
                      opacity: startingFreeGame ? 0.6 : 1,
                    }}
                    whileHover={{ scale: startingFreeGame ? 1 : 1.03 }}
                    whileTap={{ scale: startingFreeGame ? 1 : 0.97 }}
                  >
                    {startingFreeGame ? 'Starting…' : `🎁 Play free (1 card) · ${freeGames} left`}
                  </motion.button>
                )}
                <div className="flex gap-2 flex-wrap justify-center">
                  {multi.bundles.map(bundle => {
                    const isSelected = bundle.id === selectedBundleId;
                    return (
                      <button
                        key={bundle.id}
                        onClick={() => setSelectedBundleId(bundle.id)}
                        style={{
                          padding: '12px 16px',
                          borderRadius: '10px',
                          border: isSelected ? '2px solid #FFD700' : '1px solid rgba(255,255,255,0.15)',
                          background: isSelected ? 'rgba(255,215,0,0.1)' : 'rgba(255,255,255,0.03)',
                          color: isSelected ? '#FFD700' : '#8B8BD4',
                          cursor: 'pointer',
                          textAlign: 'center',
                          minWidth: '90px',
                        }}
                      >
                        <div style={{ fontWeight: 700, fontSize: '14px' }}>{bundle.label}</div>
                        <div style={{ fontSize: '13px', marginTop: '4px' }}>£{bundle.priceGBP.toFixed(2)}</div>
                        {isSoloRoom && typeof multi.soloMultipliers[bundle.id] === 'number' && (
                          <div style={{ fontSize: '11px', marginTop: '4px', color: '#00E5FF' }}>
                            Win up to {(bundleOrenPrice(bundle, multi.orenToGbpRate) * multi.soloMultipliers[bundle.id]).toLocaleString(undefined, { maximumFractionDigits: 2 })} OREN
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  {(['OREN', 'SOL'] as const).map(currency => (
                    <button
                      key={currency}
                      onClick={() => setSelectedCurrency(currency)}
                      style={{
                        padding: '6px 16px',
                        borderRadius: '8px',
                        fontSize: '12px',
                        fontWeight: 600,
                        border: selectedCurrency === currency ? '1px solid rgba(0,229,255,0.5)' : '1px solid rgba(255,255,255,0.15)',
                        background: selectedCurrency === currency ? 'rgba(0,229,255,0.08)' : 'transparent',
                        color: selectedCurrency === currency ? '#00E5FF' : '#8B8BD4',
                        cursor: 'pointer',
                      }}
                    >
                      Pay with {currency}
                    </button>
                  ))}
                </div>

                {(() => {
                  const bundle = multi.bundles.find(b => b.id === selectedBundleId);
                  if (!bundle) return null;
                  if (selectedCurrency === 'OREN') {
                    const orenAmount = bundleOrenPrice(bundle, multi.orenToGbpRate);
                    return (
                      <p style={{ color: '#8B8BD4', fontSize: '13px' }}>
                        {orenAmount.toFixed(2)} OREN
                      </p>
                    );
                  }
                  if (solPriceError) {
                    return <p style={{ color: '#FF6464', fontSize: '12px' }}>{solPriceError}</p>;
                  }
                  if (!solUsdPrice) {
                    return <p style={{ color: '#8B8BD4', fontSize: '13px' }}>Fetching live SOL price…</p>;
                  }
                  const solAmount = bundleSolPrice(bundle, multi.gbpToUsdtRate, solUsdPrice);
                  return (
                    <p style={{ color: '#8B8BD4', fontSize: '13px' }}>
                      ~{solAmount.toFixed(5)} SOL
                    </p>
                  );
                })()}

                <div className="flex flex-col items-center gap-1" style={{ fontSize: '12px', color: '#8B8BD4', textAlign: 'center', maxWidth: '300px' }}>
                  {!isSoloRoom && multi.rakePercent !== null && (
                    <p>Winner takes {Math.round((100 - multi.rakePercent * 100) * 100) / 100}% of the pot</p>
                  )}
                  {multi.jackpotEnabled && (
                    <p>Jackpot: {multi.jackpotAmountOren.toLocaleString(undefined, { maximumFractionDigits: 0 })} OREN (random bonus on a winning game)</p>
                  )}
                  <p>NOX bonus: +{multi.noxBonusDisplay} NOX per NOX number hit</p>
                </div>

                {notEnoughBalance && (
                  <p style={{ color: '#FF6464', fontSize: '12px', textAlign: 'center' }}>
                    Not enough {selectedCurrency} for this bundle
                    {selectedCurrency === 'OREN' && (
                      <>
                        {' · '}
                        <a href={BUY_OREN_URL} target="_blank" rel="noopener noreferrer" style={{ color: '#FFD700' }}>
                          Buy OREN
                        </a>
                      </>
                    )}
                  </p>
                )}

                <motion.button
                  onClick={handlePayEntryFee}
                  disabled={payingFee || notEnoughBalance || (selectedCurrency === 'SOL' && !solUsdPrice)}
                  style={{
                    padding: '12px 32px',
                    fontSize: '15px',
                    fontWeight: 700,
                    letterSpacing: '0.05em',
                    backgroundColor: 'rgba(255,215,0,0.1)',
                    border: '1px solid rgba(255,215,0,0.4)',
                    borderRadius: '10px',
                    color: '#FFD700',
                    cursor: payingFee ? 'wait' : notEnoughBalance ? 'not-allowed' : 'pointer',
                    opacity: payingFee || notEnoughBalance ? 0.6 : 1,
                  }}
                  whileHover={{ scale: payingFee || notEnoughBalance ? 1 : 1.03 }}
                  whileTap={{ scale: payingFee || notEnoughBalance ? 1 : 0.97 }}
                >
                  {payingFee ? 'Sending…' : `Pay with ${selectedCurrency}`}
                </motion.button>
                {(feeError || multi.entryFeeError) && (
                  <p style={{ color: '#FF6464', fontSize: '12px', textAlign: 'center', maxWidth: '280px', wordBreak: 'break-word' }}>
                    {feeError || multi.entryFeeError}
                  </p>
                )}
                <p style={{ color: '#8B8BD4', fontSize: '12px', textAlign: 'center', maxWidth: '280px' }}>
                  You'll be removed from the room if you don't pay within 90 seconds of connecting.
                </p>
                </>)}
              </div>
            )}

            </>)}

            {(() => {
              const notReady = isFreeRoom ? [] : multi.players.filter(p => !p.walletAddress || !p.paidEntryFee);
              const allReady = isFreeRoom ? multi.practice : notReady.length === 0;

              if (isPractice && !isFreeRoom) {
                return (
                  <p style={{ color: '#8B8BD4', fontSize: '13px', textAlign: 'center' }}>
                    {multi.practice
                      ? 'Starting your practice game…'
                      : multi.roomCode
                        ? 'Practice games are not available on this server yet. Restart or redeploy the game server with the latest files.'
                        : 'Setting up your practice game…'}
                  </p>
                );
              }

              if (mode === 'solo') {
                return !allReady ? (
                  <p style={{ color: '#FFD700', fontSize: '13px', textAlign: 'center', maxWidth: '280px' }}>
                    Connect a wallet and pay to begin — the game starts automatically once you have.
                  </p>
                ) : (
                  <p style={{ color: '#8B8BD4', fontSize: '13px', textAlign: 'center' }}>
                    Starting…
                  </p>
                );
              }

              return (
                <>
                  {isFreeRoom && !isHost && multi.practice && (
                    <p style={{ color: '#8B8BD4', fontSize: '13px', textAlign: 'center' }}>
                      Waiting for the host to start the game…
                    </p>
                  )}
                  {!allReady && !isFreeRoom && (
                    <p style={{ color: '#FFD700', fontSize: '13px', textAlign: 'center', maxWidth: '320px' }}>
                      Waiting on {notReady.map(p => p.name).join(', ')} to connect a wallet and pay for{' '}
                      cards — the game can't start until everyone has.
                    </p>
                  )}
                  {isHost && (
                    <motion.button
                      onClick={handleStartGame}
                      disabled={!allReady}
                      style={{
                        padding: '14px 40px',
                        fontSize: '16px',
                        fontWeight: 600,
                        letterSpacing: '0.1em',
                        textTransform: 'uppercase',
                        backgroundColor: '#1A1A5E',
                        border: '1px solid rgba(0,229,255,0.5)',
                        borderRadius: '12px',
                        color: allReady ? '#00E5FF' : '#3A3A6E',
                        cursor: allReady ? 'pointer' : 'not-allowed',
                        opacity: allReady ? 1 : 0.5,
                      }}
                      whileHover={{ scale: allReady ? 1.02 : 1 }}
                      whileTap={{ scale: allReady ? 0.98 : 1 }}
                    >
                      Start Game
                    </motion.button>
                  )}
                </>
              );
            })()}
            {multi.error && <p className="text-red-400 text-sm">{multi.error}</p>}
          </div>
        )}

        {(phase === 'playing' || phase === 'finished') && (
          // Laptops and desktops: caller on the left, cards on the right,
          // so the cards get the full height. Phones: one column.
          <div
            style={{
              display: 'flex',
              flexDirection: isWideScreen ? 'row' : 'column',
              alignItems: isWideScreen ? 'flex-start' : 'center',
              justifyContent: 'center',
              gap: isWideScreen ? '40px' : 0,
              width: '100%',
            }}
          >
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: isWideScreen ? '380px' : '100%', flexShrink: 0 }}>
            <motion.div
              className="flex flex-col items-center w-full"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5 }}
            >
              <div style={{ marginBottom: '12px' }}>
                <QuantumCaller
                  currentBall={currentBall}
                  isDrawing={phase === 'playing'}
                  isFrozen={victoryPhase === 'caller-freeze' || victoryPhase === 'overlay'}
                  winningCardIndex={winningCardIndex}
                />
              </div>
              {/* Full width, so the sequence scrolls inside its own row
                  instead of stretching the page sideways on phones. Before
                  the first ball an invisible copy holds its space, so the
                  cards don't jump down when it appears. */}
              <div style={{ marginBottom: '10px', width: '100%', display: 'flex', justifyContent: 'center' }}>
                {drawnBalls.length > 0 ? (
                  <DrawnSequence balls={drawnBalls} />
                ) : (
                  <div aria-hidden="true" style={{ visibility: 'hidden', width: '100%', display: 'flex', justifyContent: 'center' }}>
                    <DrawnSequence balls={[1]} />
                  </div>
                )}
              </div>
            </motion.div>

            <div className="flex flex-col items-center gap-1" style={{ marginBottom: '10px' }}>
              {/* Both daub modes side by side; the one in use is lit up. */}
              <div
                role="radiogroup"
                aria-label="Daub mode"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '3px',
                  borderRadius: '999px',
                  border: '1px solid rgba(255,255,255,0.12)',
                  background: 'rgba(255,255,255,0.04)',
                }}
              >
                <span style={{ padding: '0 6px 0 10px', fontSize: '11px', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#8B8BD4' }}>
                  Daub
                </span>
                {(['auto', 'manual'] as const).map(mode => {
                  const active = daubMode === mode;
                  const color = mode === 'manual' ? '#FFD700' : '#00E5FF';
                  const tint = mode === 'manual' ? '255,215,0' : '0,229,255';
                  return (
                    <button
                      key={mode}
                      role="radio"
                      aria-checked={active}
                      onClick={() => chooseDaubMode(mode)}
                      style={{
                        padding: '5px 14px',
                        borderRadius: '999px',
                        fontSize: '12px',
                        fontWeight: 600,
                        letterSpacing: '0.08em',
                        textTransform: 'uppercase',
                        border: active ? `1px solid rgba(${tint},0.6)` : '1px solid transparent',
                        background: active ? `rgba(${tint},0.16)` : 'transparent',
                        color: active ? color : 'rgba(255,255,255,0.45)',
                        boxShadow: active ? `0 0 10px rgba(${tint},0.25)` : 'none',
                        cursor: active ? 'default' : 'pointer',
                        transition: 'all 0.2s ease',
                      }}
                    >
                      {mode === 'manual' ? 'Manual' : 'Auto'}
                    </button>
                  );
                })}
              </div>
              {daubMode === 'manual' && phase === 'playing' && (
                <p style={{ color: '#8B8BD4', fontSize: '12px', textAlign: 'center' }}>
                  Tap called numbers to mark them. Wins are still spotted automatically.
                </p>
              )}
            </div>
          </div>

            {swipeCards && (
              // Card picker for the swipe view: one dot per card. A dot
              // glows when the number just called is on that card.
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
                <div style={{ display: 'flex', gap: '10px' }}>
                  {cards.map((card, index) => {
                    const isActive = index === activeCard;
                    const isWinner = winningCardIndex === index;
                    const hasCurrent = !isActive && currentBall !== null && card.grid.some(row => row.some(cell => cell.value === currentBall));
                    return (
                      <button
                        key={card.id}
                        onClick={() => showCard(index)}
                        aria-label={'Show card ' + (index + 1)}
                        aria-current={isActive}
                        style={{
                          width: isActive ? '26px' : '12px',
                          height: '12px',
                          borderRadius: '999px',
                          padding: 0,
                          cursor: 'pointer',
                          transition: 'all 0.25s ease',
                          border: isWinner ? '1px solid #FFD700' : '1px solid rgba(0,229,255,0.5)',
                          background: isWinner ? '#FFD700' : isActive ? '#00E5FF' : hasCurrent ? 'rgba(0,229,255,0.45)' : 'transparent',
                          boxShadow: hasCurrent ? '0 0 10px rgba(0,229,255,0.8)' : 'none',
                        }}
                      />
                    );
                  })}
                </div>
                <span style={{ fontSize: '11px', letterSpacing: '0.15em', textTransform: 'uppercase', color: '#8B8BD4' }}>
                  Card {activeCard + 1} of {cards.length} · swipe
                </span>
              </div>
            )}

            {swipeCards && <style>{'.nox-card-swiper::-webkit-scrollbar { display: none; }'}</style>}
            <motion.div
              ref={setCardRow}
              onScroll={swipeCards ? onCardsScroll : undefined}
              className={swipeCards ? 'nox-card-swiper w-full' : 'flex justify-center gap-3 px-1 flex-wrap w-full'}
              style={swipeCards ? {
                display: 'flex',
                overflowX: 'auto',
                scrollSnapType: 'x mandatory',
                scrollbarWidth: 'none',
                overscrollBehaviorX: 'contain',
              } : {
                ...(isWideScreen ? { flex: 1, minWidth: 0 } : {}),
                ...(cardRowMaxWidth ? { maxWidth: cardRowMaxWidth + 'px', marginLeft: 'auto', marginRight: 'auto' } : {}),
              }}
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: 'easeOut' }}
            >
              {cards.map((card, index) => {
                const isWinner = winningCardIndex === index;
                const hasWinner = winningCardIndex !== null;
                const cardView = (
                  <motion.div
                    key={card.id}
                    animate={{
                      opacity: hasWinner && !isWinner ? 0.2 : 1,
                      scale: isWinner && victoryPhase === 'card-scale' ? 1.12 : 1,
                      zIndex: isWinner ? 10 : 1,
                      filter: hasWinner && !isWinner ? 'blur(2px)' : 'blur(0px)',
                    }}
                    transition={{ duration: 0.5, ease: 'easeOut' }}
                  >
                    <HoloCard
                      card={card}
                      cardIndex={index}
                      drawnNumbers={new Set(drawnBalls)}
                      currentBall={currentBall}
                      isWinning={isWinner}
                      victoryPhase={victoryPhase}
                      onCellClick={(row, col) => {
                        if (daubMode !== 'manual' || phase !== 'playing') return;
                        const value = card.grid[row][col].value;
                        if (typeof value !== 'number' || !drawnBalls.includes(value)) return;
                        const key = row + '-' + col;
                        if (manualMarks[card.id]?.has(key)) return;
                        const next = { ...manualMarks, [card.id]: new Set(manualMarks[card.id]).add(key) };
                        setManualMarks(next);
                        saveManualMarks(marksGameKey, next);
                        play('daub');
                      }}
                      cellSize={cardCell}
                      /* Once the game ends every called number is shown,
                         so the winning line lights up even if a number
                         was missed. */
                      manualMarks={
                        daubMode === 'manual' && phase === 'playing'
                          ? manualMarks[card.id] ?? new Set<string>()
                          : undefined
                      }
                    />
                  </motion.div>
                );
                // Swipe view: each card takes the full width and snaps.
                return swipeCards ? (
                  <div key={card.id} style={{ flex: '0 0 100%', scrollSnapAlign: 'center', display: 'flex', justifyContent: 'center', padding: '0 4px' }}>
                    {cardView}
                  </div>
                ) : cardView;
              })}
            </motion.div>
          </div>
        )}

        {isMultiplayer && phase === 'idle' && (
          <div className="fixed inset-0 flex items-center justify-center pointer-events-none">
            <NoxLoader size={64} label="Connecting..." />
          </div>
        )}
      </div>

      <AnimatePresence>
        {showVictory && phase === 'finished' && (
          <VictoryOverlay
            winningCardIndex={winningCardIndex}
            bonusCardIndexes={bonusCardIndexes}
            roomCode={displayRoomCode || ''}
            cards={cards}
            drawnBalls={drawnBalls}
            onPlayAgain={handlePlayAgain}
            onBackToLobby={handleBackToLobby}
            isMultiplayerWinner={isMultiplayerWinner}
            isPractice={isPractice}
            guestPrize={multi.guestPrize}
            guestPrizeUnavailable={multi.guestPrizeUnavailable}
            onClaimGuestPrize={() => navigate('/claim')}
            isMultiplayerLoser={isMultiplayerLoser}
            winnerName={winnerName}
            playerName={playerName}
            /* Payout is server-initiated and automatic — these just
               reflect status as it comes in over the socket.
               payoutAmount is the real, server-computed figure —
               replaces the old hardcoded fake win-amount display. */
            payoutSignature={multi.payoutSignature}
            payoutAmount={multi.payoutAmount}
            winnerCount={multi.winnerCount}
            payoutError={multi.payoutError}
            noxBonusAmount={multi.noxBonusDisplay}
            /* Jackpot is a separate, additive prize — same
               pending/confirmed/error pattern as the payout fields
               above, just fed from the jackpot-specific socket
               messages instead. */
            jackpotWon={multi.jackpotWon}
            jackpotAmount={multi.jackpotWonAmount}
            jackpotSignature={multi.jackpotSignature}
            jackpotError={multi.jackpotError}
            /* Sharing is only offered for paid games. */
            shareResult={isMultiplayer && !isPractice ? multi.shareResult : null}
            onSetShareName={multi.setShareName}
          />
        )}
      {showLeaveConfirm && (
  <div style={{ position: 'fixed', inset: 0, zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(11,11,69,0.9)', backdropFilter: 'blur(4px)' }}>
    <div style={{ backgroundColor: '#1A1A5E', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '16px', padding: '32px', maxWidth: '380px', textAlign: 'center' }}>
      <p style={{ fontSize: '18px', fontWeight: 600, color: '#FFD700', marginBottom: '12px' }}>Leave Game?</p>
      <p style={{ fontSize: '14px', color: '#8B8BD4', marginBottom: '24px' }}>Your game is still in progress. Are you sure you want to quit?</p>
      <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
        <button onClick={() => setShowLeaveConfirm(false)} style={{ padding: '10px 24px', border: '1px solid rgba(0,229,255,0.3)', borderRadius: '8px', color: '#00E5FF', background: 'rgba(0,229,255,0.1)', cursor: 'pointer', fontWeight: 600, fontSize: '14px' }}>Stay</button>
        <button onClick={confirmLeave} style={{ padding: '10px 24px', border: '1px solid rgba(255,100,100,0.3)', borderRadius: '8px', color: '#FF6464', background: 'rgba(255,100,100,0.1)', cursor: 'pointer', fontWeight: 600, fontSize: '14px' }}>Leave</button>
      </div>
    </div>
  </div>
)}
</AnimatePresence>
<AudioSettings
        isOpen={showAudioSettings}
        onClose={() => setShowAudioSettings(false)}
        soundEnabled={soundEnabled}
        onToggleSound={toggleSound}
        voicePreset={voicePreset}
        onChangeVoice={changeVoice}
        onPreviewVoice={previewVoice}
      />
    </div>
  );
}

export default GameRoom;
