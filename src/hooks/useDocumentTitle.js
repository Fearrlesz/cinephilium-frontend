import { useEffect } from 'react';
import useSeo from './useSeo';

// Backward-compatible обёртка: страницы, которые ещё не перешли на <Seo />,
// продолжают работать без изменений. Реализация одна — useSeo, чтобы шаблон
// заголовка и описание не разъехались между двумя механизмами.
//
// DECISION: новые страницы используют <Seo /> (компонент) — он умеет og:* и
// JSON-LD. Этот хук оставлен для императивных случаев и старых вызовов.
export default function useDocumentTitle(title, description) {
  useSeo({ title, description });

  // Эффект нужен только ради useEffect внутри useSeo; отдельный вызов
  // оставлен, чтобы сигнатура и порядок вызовов не менялись у вызывающих.
  useEffect(() => {
    // Ничего: вся работа в useSeo.
  }, [title, description]);
}
