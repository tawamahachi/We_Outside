import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Copy, Share2, Vote } from 'lucide-react-native';
import { useTheme } from '@/context/ThemeContext';
import { SoftCard, DesktopContainer } from '@/components/ui';
import { serif, sans, RADIUS, SOFT_SHADOW_SM } from '@/lib/design';
import { tapHaptic } from '@/lib/haptics';
import * as Clipboard from 'expo-clipboard';
import {
  buildShareUrl,
  castPollVote,
  getPollVoterToken,
  getSharedPoll,
  listPollVotes,
  type PlanPollRecord,
  type PlanPollVote,
  openShareSheet,
} from '@/lib/plans';

const DANGER = '#D0534F';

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
        <ActivityIndicator size="large" color={colors.accent} />
        <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, marginTop: 12 }}>
          Loading group poll…
        </Text>
      </View>
    );
  }

  if (!poll) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <SoftCard contentStyle={{ padding: 24, width: '100%', maxWidth: 420 }}>
          <Text style={{ fontFamily: serif, fontSize: 20, fontWeight: '600', color: colors.textPrimary }}>
            Poll not found
          </Text>
          <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary, marginTop: 8, lineHeight: 19 }}>
            {error || 'This poll is unavailable.'}
          </Text>
          <Pressable
            onPress={() => { tapHaptic().catch(() => {}); router.back(); }}
            style={({ pressed }) => ({
              marginTop: 18,
              borderRadius: RADIUS.xl,
              backgroundColor: colors.accent,
              paddingVertical: 13,
              alignItems: 'center',
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <Text style={{ fontFamily: sans, fontSize: 14, fontWeight: '700', color: '#FFFFFF' }}>
              Go back
            </Text>
          </Pressable>
        </SoftCard>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
        <DesktopContainer maxWidth={680}>
        <View style={{ paddingHorizontal: 20, paddingTop: 56, paddingBottom: 18 }}>
          <Text
            style={{
              fontFamily: sans,
              fontSize: 11,
              fontWeight: '700',
              color: colors.accent,
              letterSpacing: 1.5,
              textTransform: 'uppercase',
              marginBottom: 16,
            }}
          >
            We Outside · Group decision
          </Text>

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Pressable
              onPress={() => { tapHaptic().catch(() => {}); router.back(); }}
              style={{
                width: 36,
                height: 36,
                borderRadius: RADIUS.soft,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.surface,
                ...SOFT_SHADOW_SM,
              }}
            >
              <ArrowLeft size={16} color={colors.textPrimary} />
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                onPress={() => { tapHaptic().catch(() => {}); Clipboard.setStringAsync(shareUrl); }}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: RADIUS.soft,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: colors.surface,
                  ...SOFT_SHADOW_SM,
                }}
              >
                <Copy size={15} color={colors.textPrimary} />
              </Pressable>
              <Pressable
                onPress={() => { tapHaptic().catch(() => {}); openShareSheet(poll.title, shareUrl); }}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: RADIUS.soft,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: colors.accent,
                  ...SOFT_SHADOW_SM,
                  shadowColor: colors.accent,
                  shadowOpacity: 0.35,
                }}
              >
                <Share2 size={15} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>

          <Text style={{ fontFamily: serif, fontSize: 26, fontWeight: '600', color: colors.textPrimary, marginTop: 18 }}>
            {poll.title}
          </Text>
          <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary, marginTop: 6, lineHeight: 19 }}>
            {poll.question}
          </Text>

          <View
            style={{
              alignSelf: 'flex-start',
              borderRadius: RADIUS.pill,
              backgroundColor: `${colors.accent}16`,
              paddingHorizontal: 12,
              paddingVertical: 5,
              marginTop: 14,
            }}
          >
            <Text style={{ fontFamily: sans, fontSize: 12, fontWeight: '700', color: colors.accent }}>
              {totalVotes} vote{totalVotes === 1 ? '' : 's'} in
            </Text>
          </View>

          <View style={{ marginTop: 16 }}>
            <Text style={{ fontFamily: sans, fontSize: 13, fontWeight: '600', color: colors.textPrimary, marginBottom: 8 }}>
              Your name (optional)
            </Text>
            <TextInput
              value={voterName}
              onChangeText={setVoterName}
              placeholder="e.g. Tawanda"
              placeholderTextColor={colors.textSecondary}
              style={{
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: RADIUS.soft,
                backgroundColor: colors.surface,
                color: colors.textPrimary,
                paddingHorizontal: 14,
                paddingVertical: 12,
                fontFamily: sans,
                fontSize: 14,
              }}
            />
          </View>

          {error ? (
            <Text style={{ fontFamily: sans, fontSize: 12, color: DANGER, marginTop: 12 }}>{error}</Text>
          ) : null}
        </View>

        <View style={{ paddingHorizontal: 20, gap: 16 }}>
          {poll.options.map((option, index) => {
            const count = counts[index] ?? 0;
            const pct = totalVotes === 0 ? 0 : Math.round((count / totalVotes) * 100);
            const selected = myVote?.option_index === index;

            return (
              <SoftCard
                key={`${option.plan_title}-${index}`}
                contentStyle={{ overflow: 'hidden' }}
                borderColor={selected ? colors.accent : undefined}
                borderWidth={selected ? 1 : 0}
              >
                <View style={{ padding: 18, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: sans, fontSize: 11, fontWeight: '700', color: colors.accent }}>
                        Option {String.fromCharCode(65 + index)}
                      </Text>
                      <Text style={{ fontFamily: serif, fontSize: 18, fontWeight: '600', color: colors.textPrimary, marginTop: 5 }}>
                        {option.plan_title}
                      </Text>
                      <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, marginTop: 5, lineHeight: 17 }}>
                        {option.tagline}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={{ fontFamily: serif, fontSize: 20, fontWeight: '700', color: colors.textPrimary }}>
                        {count}
                      </Text>
                      <Text style={{ fontFamily: sans, fontSize: 11, color: colors.textSecondary }}>
                        {pct}%
                      </Text>
                    </View>
                  </View>

                  <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.background, marginTop: 12, overflow: 'hidden' }}>
                    <View style={{ width: `${pct}%`, height: '100%', borderRadius: 3, backgroundColor: colors.accent }} />
                  </View>
                </View>

                <View style={{ padding: 18, gap: 8 }}>
                  {option.itinerary.map((stop, stopIndex) => (
                    <View key={`${stop.location}-${stopIndex}`} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                      <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, flex: 1 }}>
                        {stopIndex + 1}. {stop.location}
                      </Text>
                      <Text style={{ fontFamily: sans, fontSize: 12, fontWeight: '600', color: colors.textPrimary }}>
                        ${stop.estimated_cost_usd}
                      </Text>
                    </View>
                  ))}
                </View>

                <Pressable
                  onPress={() => { tapHaptic().catch(() => {}); handleVote(index); }}
                  disabled={submitting}
                  style={({ pressed }) => ({
                    borderTopWidth: 1,
                    borderTopColor: colors.border,
                    backgroundColor: selected ? colors.accent : 'transparent',
                    paddingVertical: 14,
                    alignItems: 'center',
                    opacity: submitting ? 0.6 : pressed ? 0.8 : 1,
                  })}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Vote size={14} color={selected ? '#FFFFFF' : colors.accent} />
                    <Text style={{ fontFamily: sans, fontSize: 13, fontWeight: '700', color: selected ? '#FFFFFF' : colors.accent }}>
                      {selected ? 'Update my vote' : 'Vote for this plan'}
                    </Text>
                  </View>
                </Pressable>
              </SoftCard>
            );
          })}
        </View>
        </DesktopContainer>
      </ScrollView>
    </View>
  );
}
