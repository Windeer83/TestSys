export type Verification = 'system' | 'web_supported' | 'reasoned' | 'question_issue';
export interface Question { id: string; number: number; type: string; stem: string; options: string[]; courses: number[]; answer: string | null; acceptedAnswers?: string[]; answerDisplay: string; verification: Verification; note: string; sources: { title: string; url: string }[]; enabled?: boolean; frequency?: { count: number; rounds: number; rank: number } }
export interface Course { number: number; name: string; count: number }
export interface Bank { version: string; courses: Course[]; questions: Question[] }
export interface StudyRecord { attempts: number; correct: number; wrong: number; favorite: boolean; mastered: boolean; lastAt?: number }
export interface Options { mode: 'practice' | 'exam'; course: string; type: string; count: number; order: 'sequence' | 'random'; pool: 'all' | 'wrong' | 'favorite'; minutes: number }
export interface Result { correct: number; scored: number; answered: number; excluded: number; score: number | null; results: Record<string, boolean | null> }
export interface Session { id: string; mode: 'practice' | 'exam'; ids: string[]; answers: Record<string, string>; graded: Record<string, boolean | null>; current: number; status: 'active' | 'completed' | 'archived'; created: number; updated: number; deadline: number | null; options: Omit<Options, 'count'> & { count?: number }; result?: Result }
export interface History { id: string; mode: string; count: number; result: Result; created: number; status: string; completed?: number }
export interface State { bankVersion: string; user: { id: string; username: string | null }; records: Record<string, StudyRecord>; active: Session[]; history: History[] }
export type View = 'practice' | 'exam' | 'wrong' | 'favorites' | 'history' | 'bank' | 'admin';
