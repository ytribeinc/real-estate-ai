import axios from 'axios';

const api = axios.create({ baseURL: '/api' });

export interface Customer {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  line_id?: string;
  source: string;
  status: string;
  score: number;
  budget_min?: number;
  budget_max?: number;
  area?: string;
  rooms?: string;
  move_date?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
  message_count?: number;
  viewing_count?: number;
  pending_followups?: number;
  has_overdue_viewing?: boolean;
}

export interface Message {
  id: string;
  customer_id: string;
  direction: 'in' | 'out';
  channel: string;
  content: string;
  is_ai_generated: number;
  sent_at: string;
}

export interface Viewing {
  id: string;
  customer_id: string;
  property_name: string;
  scheduled_at: string;
  status: string;
  notes?: string;
}

export interface DashboardData {
  totalCustomers: number;
  newToday: number;
  statusBreakdown: Array<{ status: string; count: number }>;
  avgScore: number;
  highPriority: number;
  pendingFollowups: number;
  scheduledViewings: number;
  totalMessages: number;
  aiMessages: number;
  conversionRate: string;
  aiUsageRate: string;
  weeklyTrend: Array<{ date: string; count: number }>;
  scoreDistribution: Array<{ label: string; count: number }>;
  topCustomers: Customer[];
}

export const customersApi = {
  list: (params?: { status?: string; search?: string; sort?: string }) =>
    api.get<Customer[]>('/customers', { params }).then(r => r.data),
  get: (id: string) =>
    api.get<{ customer: Customer; messages: Message[]; viewings: Viewing[]; followups: any[]; inquiries: any[]; scoreHistory: any[] }>(`/customers/${id}`).then(r => r.data),
  create: (data: Partial<Customer> & { inquiryMessage?: string; propertyName?: string }) =>
    api.post<Customer>('/customers', data).then(r => r.data),
  update: (id: string, data: Partial<Customer>) =>
    api.put<Customer>(`/customers/${id}`, data).then(r => r.data),
  recalculateScore: (id: string) =>
    api.post(`/customers/${id}/recalculate-score`).then(r => r.data),
};

export const messagesApi = {
  generateInitial: (customerId: string, inquiryMessage: string, propertyName?: string) =>
    api.post<{ text: string }>('/messages/generate/initial', { customerId, inquiryMessage, propertyName }).then(r => r.data),
  generateFollowup: (customerId: string, followUpNumber?: number) =>
    api.post<{ text: string }>('/messages/generate/followup', { customerId, followUpNumber }).then(r => r.data),
  generateViewing: (customerId: string) =>
    api.post<{ text: string }>('/messages/generate/viewing', { customerId }).then(r => r.data),
  analyze: (inquiryMessage: string) =>
    api.post('/messages/analyze', { inquiryMessage }).then(r => r.data),
  send: (customerId: string, content: string, channel?: string, isAiGenerated?: boolean) =>
    api.post<Message>('/messages/send', { customerId, content, channel, isAiGenerated }).then(r => r.data),
  receive: (customerId: string, content: string, channel?: string) =>
    api.post<Message>('/messages/receive', { customerId, content, channel }).then(r => r.data),
  createFollowup: (data: { customerId: string; scheduledAt: string; type?: string; content?: string }) =>
    api.post('/messages/followups', data).then(r => r.data),
  completeFollowup: (id: string) =>
    api.put(`/messages/followups/${id}/complete`).then(r => r.data),
};

export const calendarApi = {
  events: () => api.get<any[]>('/calendar/events').then(r => r.data),
  status: () => api.get<{ connected: boolean }>('/calendar/status').then(r => r.data),
};

export const analyticsApi = {
  dashboard: () => api.get<DashboardData>('/analytics/dashboard').then(r => r.data),
  conversion: () => api.get('/analytics/conversion').then(r => r.data),
  viewings: () => api.get('/analytics/viewings').then(r => r.data),
  overdueViewings: () => api.get<any[]>('/analytics/viewings/overdue').then(r => r.data),
  newFromEmail: () => api.get<any[]>('/analytics/viewings/new-from-email').then(r => r.data),
  createViewing: (data: { customerId: string; propertyName: string; scheduledAt: string; notes?: string }) =>
    api.post<{ id: string; calendarLink?: string }>('/analytics/viewings', data).then(r => r.data),
  setViewingResult: (viewingId: string, result: 'viewing_done' | 'negotiating' | 'lost') =>
    api.put(`/analytics/viewings/${viewingId}/result`, { result }).then(r => r.data),
};

