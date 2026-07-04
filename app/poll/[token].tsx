import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Copy, Share2, Vote } from 'lucide-react-native';
import { useTheme } from '@/context/ThemeContext';
import { ExtrudedText } from '@/components/ui';
import { DEPTH } from '@/lib/design';
import * as Clipboard from 'expo-clipboard';
import {
  buildShareUrl,
  castPollVote,
  getPollVoterToken,
  getSharedPoll,
  listPollVotes,
  openShareSheet,
  type PlanPollRecord,
  type PlanPollVote,
} from '@/lib/plans';

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

export default function PollScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { token } = useLocalSearchParams<{ token: string }>();
  const [poll, setPoll] = useState<PlanPollRecord | null>(null);
  const [votes, setVotes] = useState<PlanPollVote[]>([]);
  const [voterToken, setVoterToken] = useState('');
  const [voterName, setVoterName] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;

    async function load() {
      if (!token) return;
      setLoading(true);
      setError('');
      try {
        const [pollRow, tokenValue] = await Promise.all([
          getSharedPoll(token),
          getPollVoterToken(),
        ]);

        if (!mounted) return;
        setPoll(pollRow);
        setVoterToken(tokenValue);

        if (pollRow) {
          const voteRows = await listPollVotes(pollRow.id);
          if (mounted) setVotes(voteRows);
        }
      } catch (err: any) {
        if (mounted) setError(err?.message ?? 'Failed to load poll.');
      } finally {
        if (mounted) setLoading(false);
      }
    }

    load();
    return () => { mounted = false; };
  }, [token]);

  const shareUrl = useMemo(
    () => (poll ? buildShareUrl(`/poll/${poll.share_token}`) : ''),
    [poll]
  );
  const counts = useMemo(() => {
    return (poll?.options ?? []).map((_, index) => votes.filter((vote) => vote.option_index === index).length);
  }, [poll, votes]);
  const totalVotes = counts.reduce((sum, count) => sum + count, 0);
  const myVote = votes.find((vote) => vote.voter_token === voterToken) ?? null;

  async function refreshVotes(currentPoll: PlanPollRecord) {
    const latest = await listPollVotes(currentPoll.id);
    setVotes(latest);
  }

  async function handleVote(optionIndex: number) {
    if (!poll) return;
    setSubmitting(true);
    setError('');
    try {
      await castPollVote({
        pollId: poll.id,
        optionIndex,
        voterName,
      });
      await refreshVotes(poll);
    } catch (err: any) {
      setError(err?.message ?? 'Failed to submit vote.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color={colors.textPrimary} />
        <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textSecondary, marginTop: 12, letterSpacing: 2 }}>
          LOADING GROUP POLL...
        </Text>
      </View>
    );
  }

  if (!poll) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <View style={{ borderWidth: 1, borderColor: colors.textPrimary, padding: 24, width: '100%' }}>
          <Text style={{ fontFamily: mono, fontSize: 18, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase' }}>
            POLL NOT FOUND
          </Text>
          <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textSecondary, marginTop: 10 }}>
            {error || 'This poll is unavailable.'}
          </Text>
          <Pressable
            onPress={() => router.back()}
            style={{ marginTop: 16, borderWidth: 1, borderColor: colors.textPrimary, backgroundColor: colors.textPrimary, paddingVertical: 12, alignItems: 'center' }}
          >
            <Text style={{ fontFamily: mono, fontSize: 11, fontWeight: '900', color: colors.background, letterSpacing: 2 }}>
              GO BACK
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <View style={{ paddingHorizontal: 16, paddingTop: 56, paddingBottom: 18 }}>
          <ExtrudedText
            fontSize={15}
            depth={3}
            letterSpacing={-1}
            color={colors.textPrimary}
            shadowColor={colors.accent}
            style={{ marginBottom: 16 }}
          >
            WE OUTSIDE
          </ExtrudedText>

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Pressable onPress={() => router.back()} style={{ borderWidth: 1, borderColor: colors.textPrimary, padding: 8 }}>
              <ArrowLeft size={18} color={colors.textPrimary} />
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable onPress={() => Clipboard.setStringAsync(shareUrl)} style={{ borderWidth: 1, borderColor: colors.textPrimary, padding: 8 }}>
                <Copy size={16} color={colors.textPrimary} />
              </Pressable>
              <Pressable onPress={() => openShareSheet(poll.title, shareUrl)} style={{ borderWidth: 1, borderColor: colors.textPrimary, padding: 8, backgroundColor: colors.textPrimary }}>
                <Share2 size={16} color={colors.background} />
              </Pressable>
            </View>
          </View>

          <Text style={{ fontFamily: mono, fontSize: 10, color: colors.accent, marginTop: 18, letterSpacing: 3 }}>
            // GROUP DECISION
          </Text>
          <Text style={{ fontFamily: mono, fontSize: 24, fontWeight: '900', color: colors.textPrimary, marginTop: 8, textTransform: 'uppercase' }}>
            {poll.title}
          </Text>
          <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textSecondary, marginTop: 8, lineHeight: 18 }}>
            {poll.question}
          </Text>

          <View style={{ borderWidth: 1, borderColor: colors.textPrimary, paddingHorizontal: 12, paddingVertical: 10, marginTop: 16 }}>
            <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textPrimary }}>
              {totalVotes} VOTE{totalVotes === 1 ? '' : 'S'} LOCKED
            </Text>
          </View>

          <View style={{ marginTop: 16 }}>
            <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, marginBottom: 8, letterSpacing: 2 }}>
              NAME FOR THE POLL (OPTIONAL)
            </Text>
            <TextInput
              value={voterName}
              onChangeText={setVoterName}
              placeholder="e.g. Tawanda"
              placeholderTextColor={colors.textSecondary}
              style={{
                borderWidth: 1,
                borderColor: colors.textPrimary,
                color: colors.textPrimary,
                paddingHorizontal: 12,
                paddingVertical: 12,
                fontFamily: mono,
                fontSize: 11,
              }}
            />
          </View>

          {error ? (
            <Text style={{ fontFamily: mono, fontSize: 10, color: '#f87171', marginTop: 12 }}>{error}</Text>
          ) : null}
        </View>

        <View style={{ paddingHorizontal: 16, gap: 16 }}>
          {poll.options.map((option, index) => {
            const count = counts[index] ?? 0;
            const pct = totalVotes === 0 ? 0 : Math.round((count / totalVotes) * 100);
            const selected = myVote?.option_index === index;

            return (
              <View
                key={`${option.plan_title}-${index}`}
                style={{
                  borderWidth: 1.5,
                  borderColor: colors.textPrimary,
                  borderRadius: 8,
                  backgroundColor: colors.surface,
                  overflow: "hidden",
                  shadowColor: colors.hardShadow,
                  shadowOffset: { width: DEPTH.md, height: DEPTH.md },
                  shadowOpacity: 1,
                  shadowRadius: 0,
                  elevation: 6,
                }}
              >
                <View style={{ padding: 16, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textSecondary, letterSpacing: 2 }}>
                        OPTION {String.fromCharCode(65 + index)}
                      </Text>
                      <Text style={{ fontFamily: mono, fontSize: 16, fontWeight: '900', color: colors.textPrimary, marginTop: 6, textTransform: 'uppercase' }}>
                        {option.plan_title}
                      </Text>
                      <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, marginTop: 8 }}>
                        {option.tagline}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={{ fontFamily: mono, fontSize: 18, fontWeight: '900', color: colors.textPrimary }}>
                        {count}
                      </Text>
                      <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary }}>
                        {pct}%
                      </Text>
                    </View>
                  </View>

                  <View style={{ height: 8, borderWidth: 1, borderColor: colors.textPrimary, borderRadius: 4, marginTop: 12, overflow: "hidden" }}>
                    <View style={{ width: `${pct}%`, height: '100%', backgroundColor: colors.accent }} />
                  </View>
                </View>

                <View style={{ padding: 16, gap: 8 }}>
                  {option.itinerary.map((stop, stopIndex) => (
                    <View key={`${stop.location}-${stopIndex}`} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                      <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, flex: 1 }}>
                        {stopIndex + 1}. {stop.location}
                      </Text>
                      <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textPrimary }}>
                        ${stop.estimated_cost_usd}
                      </Text>
                    </View>
                  ))}
                </View>

                <Pressable
                  onPress={() => handleVote(index)}
                  disabled={submitting}
                  style={{
                    borderTopWidth: 1,
                    borderTopColor: colors.border,
                    backgroundColor: selected ? colors.textPrimary : colors.background,
                    paddingVertical: 14,
                    alignItems: 'center',
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Vote size={14} color={selected ? colors.background : colors.textPrimary} />
                    <Text style={{ fontFamily: mono, fontSize: 10, fontWeight: '900', color: selected ? colors.background : colors.textPrimary, letterSpacing: 2 }}>
                      {selected ? 'UPDATE MY VOTE' : 'VOTE FOR THIS PLAN'}
                    </Text>
                  </View>
                </Pressable>
              </View>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}
