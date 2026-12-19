import React, { useEffect, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Globe, MapPin, MessageSquare, ShieldCheck, Star } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { usePageMeta } from '../lib/usePageMeta';
import { translateCountry, translateHomeCity } from '../i18n/translations';
import { ListingCard } from '../components/ListingCard';
import { UserAvatar } from '../components/UserAvatar';
import type { Listing, Review } from '../types';

interface PublicProfileResponse {
  user: {
    id: number;
    name: string;
    avatar_url: string;
    bio: string;
    verified: boolean;
    home_city: string;
    current_district: string;
    location_shared: boolean;
    location_status: string;
    rating_avg: number;
    rating_count: number;
    response_rate: number;
    response_time_en: string;
    response_time_pl: string;
    created_at: string;
  };
  visitedCities: Array<{ id: number; city: string; country: string; visited_from: string; visited_to: string }>;
  listings: Listing[];
  reviewsReceived: Review[];
}

export const ProfilePage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { lang, openAuthThen, notify } = useApp();
  const [data, setData] = useState<PublicProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);

  usePageMeta(
    data ? `${data.user.name} (${data.user.current_district || 'Warsaw'}) — Nomady` : null,
    data?.user.bio ? data.user.bio.slice(0, 155) : null
  );

  useEffect(() => {
    setLoading(true);
    api<PublicProfileResponse>(`/api/users/${id}`)
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="pt-24 max-w-5xl mx-auto px-4 animate-pulse space-y-6">
        <div className="h-44 rounded-3xl bg-white border border-surface-border" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="pt-28 text-center space-y-3">
        <h1 className="font-display text-2xl font-bold">
          {lang === 'pl' ? 'Nie znaleziono użytkownika' : 'Member not found'}
        </h1>
        <Link to="/marketplace" className="text-xs font-bold underline">
          {lang === 'pl' ? 'Powrót na rynek' : 'Back to Marketplace'}
        </Link>
      </div>
    );
  }

  const member = data.user;

  const handleMessage = () => {
    openAuthThen(async (loggedInUser) => {
      if (loggedInUser.id === member.id) {
        navigate('/dashboard');
        return;
      }
      try {
        const res = await api<{ conversation: { id: number } }>('/api/messages/conversations', {
          method: 'POST',
          body: JSON.stringify({
            peer_id: member.id,
            initial_message:
              lang === 'pl'
                ? `Cześć ${member.name}! Piszę z Twojego profilu na Nomady.`
                : `Hi ${member.name}! Reaching out from your Nomady Warsaw profile.`,
          }),
        });
        navigate(`/messages?c=${res.conversation.id}`);
      } catch (err) {
        notify((err as Error).message, 'err');
      }
    });
  };

  return (
    <div className="pt-[72px] sm:pt-24 pb-24 bg-surface-bg text-ink-primary min-h-screen mobile-bottom-pad">
      <div className="max-w-5xl mx-auto px-3.5 sm:px-6 space-y-6 sm:space-y-8">
        <Link to="/marketplace" className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-secondary">
          <ArrowLeft className="w-4 h-4" /> {lang === 'pl' ? 'Społeczność Warszawy' : 'Warsaw Community'}
        </Link>

        <div className="p-4 sm:p-8 rounded-3xl bg-white border border-surface-border shadow-airbnb flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-6">
          <div className="flex items-start sm:items-center gap-4 sm:gap-5">
            <UserAvatar
              src={member.avatar_url}
              name={member.name}
              sizeClass="w-16 h-16 sm:w-20 sm:h-20 text-xl sm:text-2xl border-2 sm:border-4 border-surface-bg shadow-sm"
            />
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold">{member.name}</h1>
                {member.verified && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-nomad-emerald/15 text-nomad-emerald text-xs font-bold">
                    <ShieldCheck className="w-3.5 h-3.5" /> {lang === 'pl' ? 'Zweryfikowany Nomad' : 'Verified Nomad'}
                  </span>
                )}
              </div>
              <div className="text-xs text-ink-muted flex flex-wrap items-center gap-2">
                <span>
                  <MapPin className="w-3.5 h-3.5 inline text-nomad-green" />{' '}
                  {member.current_district && member.current_district !== 'Warsaw'
                    ? `${member.current_district}, ${lang === 'pl' ? 'Warszawa' : 'Warsaw'}`
                    : lang === 'pl'
                      ? 'Warszawa'
                      : 'Warsaw'}
                </span>
                <span>·</span>
                {member.home_city ? (
                  <span>{lang === 'pl' ? `Z: ${translateHomeCity(member.home_city, lang)}` : `From ${member.home_city}`}</span>
                ) : null}
                <span>·</span>
                <span>
                  <Star className="w-3.5 h-3.5 inline fill-nomad-amber text-nomad-amber" />{' '}
                  {member.rating_count > 0
                    ? `${Number(member.rating_avg || 5).toFixed(2)} (${member.rating_count})`
                    : lang === 'pl'
                      ? 'Nowy profil'
                      : 'New'}
                </span>
              </div>
              <p className="text-sm text-ink-secondary max-w-xl pt-1">{member.bio}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleMessage}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-ink-primary text-white text-xs font-bold hover:bg-cinema-elevated shrink-0"
          >
            <MessageSquare className="w-4 h-4" />
            {lang === 'pl' ? 'Napisz wiadomość' : 'Message Member'}
          </button>
        </div>

        {data.visitedCities.length > 0 && (
          <div className="space-y-3">
            <h2 className="font-display font-bold text-lg flex items-center gap-2">
              <Globe className="w-4 h-4 text-nomad-green" />{' '}
              {lang === 'pl' ? `Miasta w Paszporcie (${data.visitedCities.length})` : `Passport Cities (${data.visitedCities.length})`}
            </h2>
            <div className="flex flex-wrap gap-2">
              {data.visitedCities.map((c) => (
                <span key={c.id} className="px-3.5 py-2 rounded-full bg-white border border-surface-border text-xs font-bold">
                  {c.city}, {translateCountry(c.country, lang)}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-4">
          <h2 className="font-display font-bold text-xl">
            {lang === 'pl' ? `Aktywne ogłoszenia w Warszawie (${data.listings.length})` : `Active Warsaw Listings (${data.listings.length})`}
          </h2>
          {data.listings.length === 0 ? (
            <p className="text-sm text-ink-muted">
              {lang === 'pl' ? 'Brak aktywnych ogłoszeń.' : 'No active listings right now.'}
            </p>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6">
              {data.listings.map((l) => (
                <ListingCard key={l.id} listing={l} />
              ))}
            </div>
          )}
        </div>

        {data.reviewsReceived.length > 0 && (
          <div className="p-6 rounded-3xl bg-white border border-surface-border space-y-4">
            <h2 className="font-display font-bold text-lg">
              {lang === 'pl' ? `Opinie społeczności (${data.reviewsReceived.length})` : `Community Reviews (${data.reviewsReceived.length})`}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {data.reviewsReceived.map((r) => (
                <div key={r.id} className="p-4 rounded-2xl bg-surface-bg border border-surface-border space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>{r.author_name}</span>
                    <span>{r.rating}.0 ★</span>
                  </div>
                  <p className="text-sm text-ink-secondary">{r.comment}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
