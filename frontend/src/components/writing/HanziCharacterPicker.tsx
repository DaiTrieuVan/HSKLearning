import React, { useState } from 'react'
import { Search, Sparkles, CheckCircle2, AlertCircle } from 'lucide-react'
import { type HanziStrokeSummary, checkCharactersSupport } from '../../api/writing'

export interface HanziCharacterPickerProps {
  token: string
  selectedHanzi: string
  onSelectHanzi: (hanzi: string) => void
}

const COMMON_HSK1_CHARACTERS = ['你', '好', '我', '他', '她', '们', '不', '很', '是', '吗', '水', '人', '大', '中', '国']

export const HanziCharacterPicker: React.FC<HanziCharacterPickerProps> = ({
  token,
  selectedHanzi,
  onSelectHanzi,
}) => {
  const [inputText, setInputText] = useState<string>('')
  const [summaries, setSummaries] = useState<HanziStrokeSummary[]>([])
  const [loading, setLoading] = useState<boolean>(false)
  const [inputError, setInputError] = useState<string>('')

  const handleCheckSupport = async (text: string) => {
    const trimmed = text.trim()
    if (!trimmed) {
      setInputError('Vui lòng nhập chữ Hán cần tra cứu')
      return
    }

    setInputError('')
    setLoading(true)
    try {
      const results = await checkCharactersSupport(token, trimmed)
      // Chỉ giữ thanh chọn nhiều chữ nếu người dùng nhập từ có từ 2 chữ Hán trở lên hoặc chữ chưa hỗ trợ
      if (results.length > 1 || results.some(r => !r.supported)) {
        setSummaries(results)
      } else {
        setSummaries([])
      }

      if (results.length > 0) {
        onSelectHanzi(results[0].character)
      }
    } catch {
      setInputError('Không thể kiểm tra dữ liệu chữ Hán. Vui lòng thử lại.')
    } finally {
      setLoading(false)
    }
  }

  const handleQuickPick = (char: string) => {
    setInputText(char)
    setInputError('')
    setSummaries([])
    onSelectHanzi(char)
  }

  return (
    <div className="flex flex-col gap-2 bg-white px-3 py-2.5 sm:px-4 sm:py-2.5 rounded-2xl border border-slate-200/90 shadow-xs">
      {/* Hàng chính: Ô tìm chữ + Danh sách HSK 1 phổ biến nằm gọn trên 1 dòng desktop */}
      <div className="flex flex-col xl:flex-row xl:items-center gap-2.5 min-w-0">
        {/* Ô nhập chữ tự do */}
        <div className="flex items-center gap-1.5 shrink-0 xl:w-[300px] min-w-0">
          <div className="relative flex-1 min-w-0">
            <input
              type="text"
              value={inputText}
              onChange={e => setInputText(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  void handleCheckSupport(inputText)
                }
              }}
              placeholder="Nhập chữ Hán (vd: 你, 你好)..."
              maxLength={20}
              className="w-full box-border px-3 py-1.5 rounded-xl text-sm border border-slate-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none transition"
            />
          </div>

          <button
            type="button"
            onClick={() => void handleCheckSupport(inputText)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold text-xs text-white bg-emerald-500 hover:bg-emerald-600 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer shrink-0 whitespace-nowrap transition"
          >
            <Search className="w-3.5 h-3.5 shrink-0" />
            <span>{loading ? 'Đang tìm...' : 'Chọn chữ'}</span>
          </button>
        </div>

        <div className="hidden xl:block w-px h-7 bg-slate-200 shrink-0" />

        {/* Gợi ý nhanh chữ Hán HSK 1 phổ biến */}
        <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-slate-500 mr-1 whitespace-nowrap">
            <Sparkles className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span>HSK 1:</span>
          </span>
          {COMMON_HSK1_CHARACTERS.map(char => {
            const isSelected = char === selectedHanzi
            return (
              <button
                key={char}
                type="button"
                onClick={() => handleQuickPick(char)}
                className={`w-8 h-8 rounded-lg text-[0.95rem] font-extrabold cursor-pointer inline-flex items-center justify-center transition ${
                  isSelected
                    ? 'border-2 border-emerald-500 bg-emerald-50 text-emerald-700 shadow-xs'
                    : 'border border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/50'
                }`}
              >
                {char}
              </button>
            )
          })}
        </div>
      </div>

      {inputError && (
        <div className="text-xs text-red-600 font-semibold">{inputError}</div>
      )}

      {/* Chỉ hiển thị thanh chọn từng chữ khi người dùng tra cụm nhiều chữ (vd: 你好) hoặc chữ chưa có dữ liệu */}
      {summaries.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-slate-100">
          <span className="text-[11px] font-bold text-slate-400 mr-1">Kết quả tách chữ:</span>
          {summaries.map(item => {
            const isSelected = item.character === selectedHanzi
            return (
              <button
                key={item.character}
                type="button"
                onClick={() => onSelectHanzi(item.character)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold cursor-pointer transition ${
                  isSelected
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                    : item.supported
                    ? 'border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-300'
                    : 'border-red-200 bg-red-50 text-red-700'
                }`}
              >
                <span className="text-sm font-extrabold">{item.character}</span>
                {item.supported ? (
                  <span className="inline-flex items-center gap-0.5 text-[11px] text-emerald-600">
                    <CheckCircle2 className="w-3 h-3" />
                    {item.strokeCount} nét
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-0.5 text-[11px] text-red-600">
                    <AlertCircle className="w-3 h-3" />
                    Chưa hỗ trợ
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
