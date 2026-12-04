export interface MemberListItem {
  id: string;
  email: string;
  displayName: string;
  role: 'member' | 'admin';
  quizPassed: boolean;
  createdAt: string;
}

export function formatRoleLabel(role: 'member' | 'admin'): string {
  return role === 'admin' ? '管理員' : '一般會員';
}

export function formatQuizStatusLabel(quizPassed: boolean): string {
  return quizPassed ? '已通過' : '未通過';
}

export function formatRegisteredAt(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}
