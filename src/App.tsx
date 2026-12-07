import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Play,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { ClubCrest } from './components/ClubCrest';
import { DashboardView } from './components/DashboardView';
import { FacilitiesView } from './components/FacilitiesView';
import { LeagueView } from './components/LeagueView';
import { MatchView } from './components/MatchView';
import { SeasonEndModal } from './components/SeasonEndModal';
import { SquadView } from './components/SquadView';
import { TacticsView } from './components/TacticsView';
import { TitleScreen } from './components/TitleScreen';
import { TransferView } from './components/TransferView';
import { soundEngine } from './game/audio';
import {
  applyCompletedMatchAndAdvanceRound,
  createNewCareer,
  loadGameFromStorage,
  saveGameToStorage,
  startNextSeason,
} from './game/career';
import { createUserAvatarPlayer, DEFAULT_STARTING_CLUB_ID, DIVISION_LABELS } from './game/data';
import {
  FACILITIES_CONFIG,
  generateScoutedGemPlayer,
  generateYouthAcademyGraduate,
  MAX_SQUAD_SIZE,
  SCOUT_DISCOVERY_COOLDOWN,
  upgradeClubFacility,
  YOUTH_INTAKE_COOLDOWN,
} from './game/facilities';
import { autoPickLineup } from './game/tactics';
import { canReleasePlayer, canSellPlayer, generateIncomingOfferForPlayer } from './game/transfers';
import {
  ActiveTab,
  FacilityId,
  GameSaveState,
  LiveMatchState,
  SpecificPosition,
  TeamTactics,
} from './game/types';

function shouldAutoStart(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

export default function App() {
  const [savedOnDisk, setSavedOnDisk] = useState<GameSaveState | null>(() =>
    loadGameFromStorage()
  );

  const [save, setSave] = useState<GameSaveState | null>(() => {
    if (shouldAutoStart()) {
      return loadGameFromStorage() ?? createNewCareer(DEFAULT_STARTING_CLUB_ID);
    }
    return null;
  });

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [showSeasonModal, setShowSeasonModal] = useState(false);
  const [postMatchInjuryToast, setPostMatchInjuryToast] = useState<
    { playerName: string; position: string; injuryType: string; injuryRounds: number }[] | null
  >(null);

  // Mirror game state machine onto document.body.dataset.state
  useEffect(() => {
    if (!save) {
      document.body.dataset.state = 'title';
    } else if (save.currentRound > 18 && showSeasonModal) {
      document.body.dataset.state = 'gameover';
    } else {
      document.body.dataset.state = 'playing';
    }
  }, [save, showSeasonModal]);

  // Persist career automatically on every state update
  useEffect(() => {
    if (save) {
      saveGameToStorage(save);
      setSavedOnDisk(save);
    }
  }, [save]);

  const userClub = useMemo(
    () => (save ? save.clubs.find((c) => c.id === save.userClubId) ?? save.clubs[0] : null),
    [save]
  );

  const userSquad = useMemo(
    () => (save && userClub ? save.players.filter((p) => p.clubId === userClub.id) : []),
    [save, userClub]
  );

  const nextFixture = useMemo(() => {
    if (!save || !userClub || save.currentRound > 18) return null;
    return (
      save.fixtures.find(
        (f) =>
          f.round === save.currentRound &&
          !f.played &&
          (f.homeClubId === userClub.id || f.awayClubId === userClub.id)
      ) ?? null
    );
  }, [save, userClub]);

  const handleStartNewCareer = (
    clubId: string,
    userPlayerName?: string,
    userPlayerPosition: SpecificPosition = 'ST'
  ) => {
    soundEngine.playClick();
    const fresh = createNewCareer(clubId, 1, 20260417, {
      name: userPlayerName,
      position: userPlayerPosition,
    });
    setSave(fresh);
    setActiveTab('dashboard');
    setShowSeasonModal(false);
    document.body.dataset.state = 'playing';
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  };

  const handleContinueCareer = () => {
    if (!savedOnDisk) return;
    soundEngine.playClick();
    setSave(savedOnDisk);
    setActiveTab('dashboard');
    setShowSeasonModal(savedOnDisk.currentRound > 18);
    document.body.dataset.state = 'playing';
  };

  const handleUpdateUserTactics = (nextTactics: TeamTactics) => {
    setSave((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        clubs: prev.clubs.map((c) =>
          c.id === prev.userClubId ? { ...c, tactics: nextTactics } : c
        ),
      };
    });
  };

  const handleCompleteBuy = (
    playerId: string,
    fee: number,
    wage: number,
    signingBonus: number
  ) => {
    soundEngine.playDealSigned();
    setSave((prev) => {
      if (!prev) return prev;
      const target = prev.players.find((p) => p.id === playerId);
      const uClub = prev.clubs.find((c) => c.id === prev.userClubId);
      if (!target || !uClub) return prev;

      const sellingClub = prev.clubs.find((c) => c.id === target.clubId) ?? null;
      const totalCost = Math.round((fee + signingBonus) * 10) / 10;

      const updatedPlayers = prev.players.map((p) =>
        p.id === playerId
          ? {
              ...p,
              clubId: uClub.id,
              wage,
              transferListed: false,
              morale: Math.min(98, p.morale + 10),
            }
          : p
      );

      const updatedClubs = prev.clubs.map((c) => {
        if (c.id === uClub.id) {
          // Put newly signed player onto bench if room, keep user's chosen starting XI intact
          const bench = c.tactics.bench.includes(playerId)
            ? c.tactics.bench
            : [playerId, ...c.tactics.bench].slice(0, 7);
          return {
            ...c,
            budget: Math.max(0, Math.round((c.budget - totalCost) * 10) / 10),
            tactics: {
              ...c.tactics,
              bench,
            },
          };
        }
        if (sellingClub && c.id === sellingClub.id) {
          const remainingSquad = updatedPlayers.filter((p) => p.clubId === c.id);
          const { lineup, bench } = autoPickLineup(remainingSquad, c.tactics.formation);
          return {
            ...c,
            budget: Math.round((c.budget + fee) * 10) / 10,
            tactics: {
              ...c.tactics,
              lineup,
              bench,
            },
          };
        }
        return c;
      });

      return {
        ...prev,
        clubs: updatedClubs,
        players: updatedPlayers,
        shortlistIds: prev.shortlistIds.filter((id) => id !== playerId),
        transferHistory: [
          {
            id: `tr_${Date.now()}_${playerId}`,
            round: Math.min(18, prev.currentRound),
            playerId: target.id,
            playerName: target.name,
            position: target.position,
            fromClubName: sellingClub ? sellingClub.name : 'CLB giải đấu',
            toClubName: uClub.name,
            fee: totalCost,
            type: 'buy',
          },
          ...prev.transferHistory,
        ],
      };
    });
  };

  const handleReleasePlayer = (playerId: string): string => {
    if (!save || !userClub) return 'Không thể thanh lý cầu thủ lúc này.';
    const check = canReleasePlayer(userSquad, playerId);
    if (!check.allowed) return check.reason ?? 'Không thể thanh lý cầu thủ này.';

    const target = userSquad.find((p) => p.id === playerId);
    if (!target) return 'Không tìm thấy cầu thủ trong đội hình.';

    soundEngine.playClick();
    setSave((prev) => {
      if (!prev) return prev;
      const uClub = prev.clubs.find((c) => c.id === prev.userClubId);
      if (!uClub) return prev;

      const updatedPlayers = prev.players.filter((p) => p.id !== playerId);
      const updatedClubs = prev.clubs.map((c) => {
        if (c.id !== uClub.id) return c;
        const remaining = updatedPlayers.filter((p) => p.clubId === uClub.id);
        const wasInLineup = c.tactics.lineup.includes(playerId);
        const nextTactics = wasInLineup
          ? { ...c.tactics, ...autoPickLineup(remaining, c.tactics.formation) }
          : {
              ...c.tactics,
              bench: c.tactics.bench.filter((id) => id !== playerId),
            };
        return {
          ...c,
          tactics: nextTactics,
        };
      });

      return {
        ...prev,
        clubs: updatedClubs,
        players: updatedPlayers,
        shortlistIds: prev.shortlistIds.filter((id) => id !== playerId),
        incomingOffers: prev.incomingOffers.map((o) =>
          o.playerId === playerId && o.status === 'pending'
            ? { ...o, status: 'rejected' }
            : o
        ),
        transferHistory: [
          {
            id: `tr_${Date.now()}_${target.id}`,
            round: Math.min(18, prev.currentRound),
            playerId: target.id,
            playerName: target.name,
            position: target.position,
            fromClubName: uClub.name,
            toClubName: 'Thanh lý hợp đồng',
            fee: 0,
            type: 'release',
          },
          ...prev.transferHistory,
        ],
      };
    });

    return `Đã thanh lý hợp đồng vô thời hạn với ${target.name} (${target.position}). Cầu thủ đã rời khỏi câu lạc bộ.`;
  };

  const handleAcceptIncomingOffer = (offerId: string) => {
    soundEngine.playDealSigned();
    setSave((prev) => {
      if (!prev) return prev;
      const offer = prev.incomingOffers.find((o) => o.id === offerId && o.status === 'pending');
      if (!offer) return prev;

      const uSquad = prev.players.filter((p) => p.clubId === prev.userClubId);
      if (!canSellPlayer(uSquad, offer.playerId).allowed) return prev;

      const target = prev.players.find((p) => p.id === offer.playerId);
      const uClub = prev.clubs.find((c) => c.id === prev.userClubId);
      const buyerClub = prev.clubs.find((c) => c.id === offer.buyingClubId);
      if (!target || !uClub || !buyerClub) return prev;

      const updatedPlayers = prev.players.map((p) =>
        p.id === offer.playerId
          ? { ...p, clubId: buyerClub.id, transferListed: false }
          : p
      );

      const updatedClubs = prev.clubs.map((c) => {
        if (c.id === uClub.id) {
          const remaining = updatedPlayers.filter((p) => p.clubId === uClub.id);
          const wasInLineup = c.tactics.lineup.includes(offer.playerId);
          const nextTactics = wasInLineup
            ? { ...c.tactics, ...autoPickLineup(remaining, c.tactics.formation) }
            : {
                ...c.tactics,
                bench: c.tactics.bench.filter((id) => id !== offer.playerId),
              };
          return {
            ...c,
            budget: Math.round((c.budget + offer.offerAmount) * 10) / 10,
            tactics: nextTactics,
          };
        }
        if (c.id === buyerClub.id) {
          const buyerSquad = updatedPlayers.filter((p) => p.clubId === buyerClub.id);
          const { lineup, bench } = autoPickLineup(buyerSquad, c.tactics.formation);
          return {
            ...c,
            budget: Math.max(0.5, Math.round((c.budget - offer.offerAmount) * 10) / 10),
            tactics: { ...c.tactics, lineup, bench },
          };
        }
        return c;
      });

      return {
        ...prev,
        clubs: updatedClubs,
        players: updatedPlayers,
        incomingOffers: prev.incomingOffers.map((o) =>
          o.id === offerId
            ? { ...o, status: 'accepted' }
            : o.playerId === offer.playerId
            ? { ...o, status: 'rejected' }
            : o
        ),
        transferHistory: [
          {
            id: `tr_${Date.now()}_${target.id}`,
            round: Math.min(18, prev.currentRound),
            playerId: target.id,
            playerName: target.name,
            position: target.position,
            fromClubName: uClub.name,
            toClubName: buyerClub.name,
            fee: offer.offerAmount,
            type: 'sell',
          },
          ...prev.transferHistory,
        ],
      };
    });
  };

  const handleRejectIncomingOffer = (offerId: string) => {
    setSave((prev) =>
      prev
        ? {
            ...prev,
            incomingOffers: prev.incomingOffers.map((o) =>
              o.id === offerId ? { ...o, status: 'rejected' } : o
            ),
          }
        : prev
    );
  };

  const handleToggleShortlist = (playerId: string) => {
    setSave((prev) => {
      if (!prev) return prev;
      const exists = prev.shortlistIds.includes(playerId);
      return {
        ...prev,
        shortlistIds: exists
          ? prev.shortlistIds.filter((id) => id !== playerId)
          : [...prev.shortlistIds, playerId],
      };
    });
  };

  const handleToggleTransferListed = (playerId: string) => {
    setSave((prev) =>
      prev
        ? {
            ...prev,
            players: prev.players.map((p) =>
              p.id === playerId && !p.isUserPlayer
                ? { ...p, transferListed: !p.transferListed }
                : p
            ),
          }
        : prev
    );
  };

  const handleSaveUserPlayer = (rawName: string, position: SpecificPosition = 'ST'): string => {
    if (!save || !userClub) return 'Không thể cập nhật cầu thủ lúc này.';
    const cleanName = rawName.trim() || 'Tôi';
    const existing = save.players.find((p) => p.isUserPlayer);
    soundEngine.playClick();

    if (existing) {
      setSave((prev) =>
        prev
          ? {
              ...prev,
              players: prev.players.map((p) =>
                p.isUserPlayer ? { ...p, name: cleanName } : p
              ),
            }
          : prev
      );
      return `Đã đổi tên cầu thủ "Tôi" thành ${cleanName}.`;
    }

    const avatar = createUserAvatarPlayer(
      userClub.id,
      cleanName,
      position,
      save.seasonNumber * 1009 + save.currentRound * 31
    );
    setSave((prev) => {
      if (!prev) return prev;
      const nextPlayers = [avatar, ...prev.players];
      const nextClubs = prev.clubs.map((c) => {
        if (c.id !== prev.userClubId) return c;
        const bench = [avatar.id, ...c.tactics.bench].slice(0, 7);
        return { ...c, tactics: { ...c.tactics, bench } };
      });
      return {
        ...prev,
        clubs: nextClubs,
        players: nextPlayers,
      };
    });
    return `Đã thêm cầu thủ "${cleanName}" (${position}, OVR 70 → 110, tuổi 23 vĩnh viễn, miễn lương) vào đội hình!`;
  };

  const handleOfferPlayerToClubs = (playerId: string): string => {
    if (!save || !userClub) return 'Không thể chào bán lúc này.';
    const check = canSellPlayer(userSquad, playerId);
    if (!check.allowed) return check.reason ?? 'Không thể bán cầu thủ này.';

    const target = userSquad.find((p) => p.id === playerId);
    if (!target) return 'Không tìm thấy cầu thủ.';

    const existingPending = save.incomingOffers.find(
      (o) => o.playerId === playerId && o.status === 'pending'
    );
    if (existingPending) {
      return `Hiện đã có đề nghị đang chờ cho ${target.name}.`;
    }

    const seed = save.currentRound * 131 + save.incomingOffers.length * 17 + target.ovr;
    const offer = generateIncomingOfferForPlayer(
      { ...target, transferListed: true },
      save.clubs,
      userClub.id,
      save.currentRound,
      seed
    );

    if (!offer) {
      return `Chưa có CLB nào đủ ngân sách gửi đề nghị cho ${target.name} lúc này.`;
    }

    const buyer = save.clubs.find((c) => c.id === offer.buyingClubId);
    setSave((prev) =>
      prev
        ? {
            ...prev,
            players: prev.players.map((p) =>
              p.id === playerId ? { ...p, transferListed: true } : p
            ),
            incomingOffers: [offer, ...prev.incomingOffers],
          }
        : prev
    );
    return `${buyer?.name ?? 'Một CLB'} đã gửi đề nghị €${offer.offerAmount.toFixed(1)}M hỏi mua ${target.name}!`;
  };

  const handleUpgradeFacility = (facilityId: FacilityId): string => {
    if (!save || !userClub) return 'Không thể nâng cấp lúc này.';
    const res = upgradeClubFacility(userClub, facilityId);
    if (!res.upgraded) {
      return 'Ngân sách chưa đủ hoặc công trình đã đạt cấp độ tối đa.';
    }
    soundEngine.playDealSigned();
    setSave((prev) =>
      prev
        ? {
            ...prev,
            clubs: prev.clubs.map((c) => (c.id === prev.userClubId ? res.updatedClub : c)),
          }
        : prev
    );
    const def = FACILITIES_CONFIG[facilityId];
    return `Đã nâng cấp ${def.name} lên Cấp ${res.newLevel} (${def.levelTitles[res.newLevel - 1]}) với chi phí €${res.cost.toFixed(1)}M!`;
  };

  const handlePromoteYouthGraduate = (): string => {
    if (!save || !userClub) return 'Không thể đôn cầu thủ trẻ lúc này.';
    if (userSquad.length >= MAX_SQUAD_SIZE) {
      return `Đội hình đã đạt giới hạn tối đa ${MAX_SQUAD_SIZE} cầu thủ.`;
    }
    const roundsSince =
      save.lastYouthIntakeRound !== undefined
        ? save.currentRound - save.lastYouthIntakeRound
        : YOUTH_INTAKE_COOLDOWN;
    if (roundsSince < YOUTH_INTAKE_COOLDOWN) {
      return `Cần chờ thêm ${YOUTH_INTAKE_COOLDOWN - roundsSince} vòng đấu để mở khóa lứa học viện tiếp theo.`;
    }

    const existingNames = new Set(save.players.map((p) => p.name));
    const seed = save.seasonNumber * 1009 + save.currentRound * 73 + save.players.length * 19;
    const graduate = generateYouthAcademyGraduate(userClub, existingNames, seed);

    soundEngine.playDealSigned();
    setSave((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        lastYouthIntakeRound: prev.currentRound,
        players: [...prev.players, graduate],
        clubs: prev.clubs.map((c) => {
          if (c.id !== prev.userClubId) return c;
          const bench =
            c.tactics.bench.length < 7
              ? [...c.tactics.bench, graduate.id]
              : c.tactics.bench;
          return {
            ...c,
            tactics: { ...c.tactics, bench },
          };
        }),
      };
    });

    return `Đã đôn tài năng trẻ ${graduate.name} (${graduate.position}, ${graduate.age} tuổi, OVR ${graduate.ovr}) từ Lò đào tạo trẻ lên đội 1!`;
  };

  const handleRunScoutDiscovery = (): string => {
    if (!save || !userClub) return 'Không thể cử tuyển trạch viên lúc này.';
    const roundsSince =
      save.lastScoutDiscoveryRound !== undefined
        ? save.currentRound - save.lastScoutDiscoveryRound
        : SCOUT_DISCOVERY_COOLDOWN;
    if (roundsSince < SCOUT_DISCOVERY_COOLDOWN) {
      return `Tuyển trạch viên cần thêm ${SCOUT_DISCOVERY_COOLDOWN - roundsSince} vòng đấu để hoàn tất báo cáo mới.`;
    }

    const existingNames = new Set(save.players.map((p) => p.name));
    const rivalClubs = save.clubs.filter((c) => c.id !== userClub.id);
    const seed = save.seasonNumber * 2029 + save.currentRound * 107 + save.players.length * 31;
    const gem = generateScoutedGemPlayer(userClub, rivalClubs, existingNames, seed);
    const hostClub = save.clubs.find((c) => c.id === gem.clubId);

    soundEngine.playClick();
    setSave((prev) =>
      prev
        ? {
            ...prev,
            lastScoutDiscoveryRound: prev.currentRound,
            players: [gem, ...prev.players],
            shortlistIds: prev.shortlistIds.includes(gem.id)
              ? prev.shortlistIds
              : [gem.id, ...prev.shortlistIds],
          }
        : prev
    );

    return `Tuyển trạch viên vừa phát hiện ngọc thô ${gem.name} (${gem.nationality}, ${gem.position}, ${gem.age} tuổi, OVR ${gem.ovr}) đang được ${hostClub?.name ?? 'CLB đối thủ'} rao bán và thêm vào mục Theo dõi!`;
  };

  const handleFinishMatch = (completedMatch: LiveMatchState) => {
    if (save && userClub) {
      const userSideLive =
        completedMatch.homeClubId === userClub.id
          ? completedMatch.homePlayers
          : completedMatch.awayPlayers;
      const injuredList = userSideLive
        .filter((lp) => lp.injured && (lp.injuryRounds ?? 0) > 0)
        .map((lp) => {
          const p = save.players.find((x) => x.id === lp.playerId);
          return {
            playerName: p?.name ?? 'Cầu thủ',
            position: p?.position ?? '',
            injuryType: lp.injuryType ?? 'Chấn thương cơ',
            injuryRounds: lp.injuryRounds ?? 1,
          };
        });
      setPostMatchInjuryToast(injuredList.length > 0 ? injuredList : null);
    }

    setSave((prev) => {
      if (!prev) return prev;
      const next = applyCompletedMatchAndAdvanceRound(prev, completedMatch);
      if (next.currentRound > 18) {
        setShowSeasonModal(true);
      }
      return next;
    });
    setActiveTab('dashboard');
  };

  const handleRolloverNextSeason = () => {
    setSave((prev) => (prev ? startNextSeason(prev) : prev));
    setShowSeasonModal(false);
    setActiveTab('dashboard');
  };

  if (!save || !userClub) {
    return (
      <TitleScreen
        existingSave={savedOnDisk}
        onStartNewCareer={handleStartNewCareer}
        onContinueCareer={handleContinueCareer}
      />
    );
  }

  const pendingOfferCount = save.incomingOffers.filter((o) => o.status === 'pending').length;

  const navItems: { id: ActiveTab; label: string; icon: React.ReactNode; count?: number }[] = [
    { id: 'dashboard', label: 'Tổng Quan', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'tactics', label: 'Chiến Thuật', icon: <ClipboardList className="w-4 h-4" /> },
    {
      id: 'transfers',
      label: 'Chuyển Nhượng',
      icon: <ArrowLeftRight className="w-4 h-4" />,
      count: pendingOfferCount > 0 ? pendingOfferCount : undefined,
    },
    { id: 'facilities', label: 'Cơ Sở Hạ Tầng', icon: <Building2 className="w-4 h-4" /> },
    { id: 'squad', label: 'Đội Hình', icon: <Users className="w-4 h-4" /> },
    { id: 'league', label: 'Bảng Xếp Hạng', icon: <Trophy className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#0B1117] text-[#E6EDF3] flex flex-col lg:flex-row">
      {/* Desktop Tactical Sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:shrink-0 bg-[#0F161F] border-r border-[#1E2B3A]">
        <div className="p-4 border-b border-[#1E2B3A] flex items-center gap-3">
          <ClubCrest club={userClub} size={38} />
          <div className="min-w-0">
            <div className="font-display font-bold text-lg leading-tight text-white truncate">
              {userClub.name}
            </div>
            <div className="text-[11px] text-slate-400 font-mono-num">
              {DIVISION_LABELS[userClub.division].shortName} · Mùa {save.seasonNumber} · V{Math.min(18, save.currentRound)}/18
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Điều hướng chính">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                disabled={activeTab === 'match'}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  active
                    ? 'bg-emerald-600/18 text-emerald-300 border border-emerald-500/35'
                    : 'text-slate-300 hover:bg-[#16202C] hover:text-white border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5 whitespace-nowrap">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.count !== undefined && (
                  <span className="text-xs font-mono-num font-bold text-amber-400">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Club Budget & Return to Title */}
        <div className="p-4 border-t border-[#1E2B3A] space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Ngân sách</span>
            <span className="font-mono-num font-bold text-emerald-400">
              €{userClub.budget.toFixed(1)}M
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setSave(null);
              setActiveTab('dashboard');
            }}
            className="w-full py-2 px-3 rounded-lg bg-[#16202C] hover:bg-[#1E2C3B] text-xs font-medium text-slate-300 flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Đổi CLB / Màn Hình Chính</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Compact Top Command Strip (3 zones, single-line) */}
        <header className="sticky top-0 z-30 bg-[#0F161F]/95 border-b border-[#1E2B3A] px-4 lg:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="lg:hidden">
              <ClubCrest club={userClub} size={28} />
            </div>
            <h1 className="text-lg sm:text-xl font-display font-bold tracking-wide text-white whitespace-nowrap truncate">
              {activeTab === 'dashboard' && 'Tổng Quan Câu Lạc Bộ'}
              {activeTab === 'tactics' && 'Sa Bàn & Chiến Thuật Chi Tiết'}
              {activeTab === 'transfers' && 'Thị Trường Chuyển Nhượng'}
              {activeTab === 'facilities' && 'Cơ Sở Hạ Tầng & Nâng Cấp'}
              {activeTab === 'squad' && 'Quản Lý Đội Hình'}
              {activeTab === 'league' && 'Bảng Xếp Hạng & Lịch Thi Đấu'}
              {activeTab === 'match' && `Trực Tiếp Vòng ${save.currentRound}`}
            </h1>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="hidden sm:flex items-center gap-3 text-xs font-mono-num text-slate-300">
              <span className="text-sky-300 font-sans font-medium">
                {DIVISION_LABELS[userClub.division].shortName}
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>Vòng {Math.min(18, save.currentRound)}/18</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-emerald-400 font-semibold">
                €{userClub.budget.toFixed(1)}M
              </span>
            </div>

            {activeTab !== 'match' && nextFixture && (
              <button
                type="button"
                onClick={() => setActiveTab('match')}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Đá Vòng {save.currentRound}</span>
              </button>
            )}

            {activeTab !== 'match' && save.currentRound > 18 && (
              <button
                type="button"
                onClick={() => setShowSeasonModal(true)}
                className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                Tổng Kết Mùa Giải
              </button>
            )}
          </div>
        </header>

        {/* Mobile Compact Horizontal Navigation (non-sticky so sticky cap stays minimal) */}
        <nav
          className="lg:hidden flex items-center gap-1 overflow-x-auto px-3 py-2 bg-[#0D141C] border-b border-[#1E2B3A]"
          aria-label="Điều hướng di động"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={activeTab === 'match'}
                onClick={() => setActiveTab(item.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:bg-[#16212E]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Active View Viewport */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1360px] w-full mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardView
              save={save}
              userClub={userClub}
              userSquad={userSquad}
              nextFixture={nextFixture}
              onNavigate={setActiveTab}
              onStartMatch={() => setActiveTab('match')}
            />
          )}

          {activeTab === 'tactics' && (
            <TacticsView
              squad={userSquad}
              tactics={userClub.tactics}
              clubColor={userClub.primaryColor}
              onUpdateTactics={handleUpdateUserTactics}
            />
          )}

          {activeTab === 'transfers' && (
            <TransferView
              save={save}
              userClub={userClub}
              userSquad={userSquad}
              onCompleteBuy={handleCompleteBuy}
              onAcceptIncomingOffer={handleAcceptIncomingOffer}
              onRejectIncomingOffer={handleRejectIncomingOffer}
              onToggleShortlist={handleToggleShortlist}
              onToggleTransferListed={handleToggleTransferListed}
              onOfferPlayerToClubs={handleOfferPlayerToClubs}
            />
          )}

          {activeTab === 'facilities' && (
            <FacilitiesView
              save={save}
              userClub={userClub}
              userSquad={userSquad}
              onUpgradeFacility={handleUpgradeFacility}
              onPromoteYouthGraduate={handlePromoteYouthGraduate}
              onRunScoutDiscovery={handleRunScoutDiscovery}
              onNavigateToTransfers={() => setActiveTab('transfers')}
              onNavigateToSquad={() => setActiveTab('squad')}
            />
          )}

          {activeTab === 'squad' && (
            <SquadView
              club={userClub}
              squad={userSquad}
              onToggleTransferListed={handleToggleTransferListed}
              onReleasePlayer={handleReleasePlayer}
              onSaveUserPlayer={handleSaveUserPlayer}
              onGoToTactics={() => setActiveTab('tactics')}
            />
          )}

          {activeTab === 'league' && <LeagueView save={save} />}

          {activeTab === 'match' && nextFixture && (
            <MatchView
              fixture={nextFixture}
              clubs={save.clubs}
              players={save.players}
              userClubId={userClub.id}
              onFinishMatch={handleFinishMatch}
              onBackToHub={() => setActiveTab('dashboard')}
            />
          )}
        </main>
      </div>

      {/* Post-Match Injury Toast Notification on Hub */}
      {postMatchInjuryToast && postMatchInjuryToast.length > 0 && activeTab !== 'match' && (
        <div
          role="alert"
          data-testid="hub-injury-toast"
          className="fixed bottom-5 right-5 z-50 w-[calc(100vw-2.5rem)] max-w-md bg-[#121A23] border border-rose-500/65 rounded-lg p-4 shadow-2xl space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 text-rose-300">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <h4 className="text-sm font-display font-bold tracking-wide text-white">
                Cảnh Báo Chấn Thương Sau Trận
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setPostMatchInjuryToast(null)}
              aria-label="Đóng thông báo chấn thương"
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="space-y-1.5 text-xs max-h-56 overflow-y-auto pr-0.5">
            {postMatchInjuryToast.map((item, idx) => (
              <div
                key={idx}
                className="px-2.5 py-2 rounded bg-rose-950/45 border border-rose-500/35 flex items-center justify-between gap-2"
              >
                <div>
                  <span className="font-semibold text-white">{item.playerName}</span>
                  {item.position && (
                    <span className="ml-1.5 font-mono-num text-rose-300">({item.position})</span>
                  )}
                  <div className="text-rose-200/90 mt-0.5">{item.injuryType}</div>
                </div>
                <span className="font-mono-num font-bold text-rose-300 whitespace-nowrap shrink-0">
                  Nghỉ {item.injuryRounds} vòng
                </span>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Cầu thủ chấn thương đã được đưa ra nghỉ dưỡng tự động. Hãy để họ nghỉ ngơi đủ vòng đấu và xoay tua đội hình tránh thi đấu khi thể lực thấp.
          </p>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab('squad');
                setPostMatchInjuryToast(null);
              }}
              className="px-3 py-1.5 rounded-md bg-[#1A2533] hover:bg-[#243447] text-xs font-medium text-slate-200 cursor-pointer"
            >
              Xem Đội Hình
            </button>
            <button
              type="button"
              onClick={() => setPostMatchInjuryToast(null)}
              className="px-3 py-1.5 rounded-md bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white cursor-pointer"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}

      {/* End-of-Season Trophy & Rollover Modal */}
      {showSeasonModal && save.currentRound > 18 && (
        <SeasonEndModal
          save={save}
          userClub={userClub}
          onStartNextSeason={handleRolloverNextSeason}
          onReturnToTitle={() => {
            setShowSeasonModal(false);
            setSave(null);
          }}
        />
      )}
    </div>
  );
}
