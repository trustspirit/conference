import type { Participant } from '../types'
import { generateKeyFromParticipant, isValidParticipantKey } from './generateParticipantKey'

const SEARCH_RESULT_LIMIT = 10

/** Finds the participant whose generated key (name + birth date) equals the given key. */
export async function findParticipantByKey(
  participants: Participant[],
  key: string
): Promise<Participant | null> {
  const target = key.toUpperCase()
  if (!isValidParticipantKey(target)) return null

  const candidates = participants.filter((p) => p.name && p.birthDate)
  const keys = await Promise.all(
    candidates.map((p) => generateKeyFromParticipant(p.name, p.birthDate!))
  )
  const index = keys.findIndex((candidateKey) => candidateKey === target)
  return index >= 0 ? candidates[index] : null
}

/** Searches already-loaded participants by name, email, phone number or participant key. */
export async function searchParticipants(
  participants: Participant[],
  searchTerm: string
): Promise<Participant[]> {
  const term = searchTerm.trim()
  if (!term) return []

  const searchLower = term.toLowerCase()
  const results = participants.filter(
    (p) =>
      (p.name || '').toLowerCase().includes(searchLower) ||
      (p.email || '').toLowerCase().includes(searchLower) ||
      (p.phoneNumber || '').toLowerCase().includes(searchLower)
  )

  if (results.length < SEARCH_RESULT_LIMIT) {
    const keyMatch = await findParticipantByKey(participants, term)
    if (keyMatch && !results.some((p) => p.id === keyMatch.id)) {
      results.push(keyMatch)
    }
  }

  return results.slice(0, SEARCH_RESULT_LIMIT)
}
