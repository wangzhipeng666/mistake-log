export const subjects = ["言语理解","数量关系","判断推理","资料分析","常识判断","政治理论","未分类"] as const;
export type Subject = typeof subjects[number];
export type Fields = {
  title:string; subject:Subject; choice:string; answer:string; note:string;
  starred:boolean; mastered:boolean; reviews:number;
};
export type Question = Fields & {
  id:string; created:number; revision:number; photos:string[]; demo?: number;
};
export function photoURL(q:Question, key:string, thumb=false) {
  return "/api/photo?id="+encodeURIComponent(q.id)+"&key="+encodeURIComponent(key)+(thumb?"&thumb=1":"");
}
export const empty: Fields = {title:"",subject:"未分类",choice:"",answer:"",note:"",starred:false,mastered:false,reviews:0};
export function day(t:number) {
  return new Date(t+8*3600000).toISOString().slice(0,10);
}
export function questionTitle(q:Question) {
  const time=new Date(q.created+8*3600000).toISOString().slice(11,16);
  return q.title||("随手记 · "+time);
}
