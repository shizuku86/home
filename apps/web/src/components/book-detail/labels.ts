import type { Book, BookCopy } from './types'

export function formatLabel(format: BookCopy['format']) {
  return { paper: '紙の本', ebook: '電子書籍', audiobook: 'オーディオブック' }[
    format
  ]
}

export function statusLabel(status: BookCopy['status']) {
  return { owned: '所持中', loaned: '貸出中', removed: '手放した' }[status]
}

export function languageLabel(language: Book['language']) {
  return { ja: '日本語', ko: '韓国語', en: '英語', other: 'その他' }[language]
}
