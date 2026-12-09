import { describe, expect, it } from 'vitest'

import { emptyPrice } from '../price-input'
import { draftChange } from '../book-detail/draft'
import {
  emptyDraft,
  registrationRequest,
} from '../book-registration/registration-draft'
import { bookFieldsRequest, emptyBookFields } from './book-fields-draft'

describe('bookFieldsRequest', () => {
  it('sends empty boxes as none, and keeps lists and choices', () => {
    expect(bookFieldsRequest({ ...emptyBookFields, title: '本' })).toEqual({
      isbn: null,
      priceCode: null,
      seriesName: null,
      volumeNumber: null,
      label: null,
      labelNumber: null,
      language: 'ja',
      tags: [],
      readingStatus: 'unread',
      genres: [],
      locationName: null,
      title: '本',
      subtitle: null,
      publisher: null,
      publishedDate: null,
      description: null,
      coverImageUrl: null,
      amazonUrl: null,
      amazonProductUrl: null,
      authors: [],
    })
  })

  it('drops authors left blank', () => {
    const sent = bookFieldsRequest({
      ...emptyBookFields,
      authors: [
        { name: ' 著者 ', role: 'author' },
        { name: ' ', role: 'author' },
      ],
    })
    expect(sent.authors).toEqual([{ name: '著者', role: 'author' }])
  })
})

describe('the two forms', () => {
  it('send the same details for the same boxes', () => {
    const fields = {
      ...emptyBookFields,
      isbn: '9784000000000',
      title: '本',
      publisher: '出版社',
      tags: ['a'],
    }
    const registered = registrationRequest({ ...emptyDraft, ...fields })
    const edited = draftChange(
      { copies: [] } as unknown as Parameters<typeof draftChange>[0],
      { ...fields, price: emptyPrice, priceTouched: false },
    )
    const shared = bookFieldsRequest(fields)
    expect(registered).toMatchObject(shared)
    expect(edited).toEqual(shared)
  })
})
