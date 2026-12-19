import { empty, type Question, type Subject } from "./types";
const examples: [Subject,string,string,string,string,boolean,boolean][] = [
  ["言语理解","逻辑填空","A","C","“润物细无声”提示文化在不知不觉中影响人，对应“潜移默化”。“一蹴而就”强调很快取得成功，和上下文不符。",true,false],
  ["判断推理","图形推理","D","B","黑色三角形在四个角之间沿顺时针方向移动，每次移动一个角。第五幅回到左上角，下一幅应在右上角。",false,false],
  ["数量关系","工程问题","A","B","把工程总量看作 36 份，甲、乙每天分别完成 3 份和 2 份。合作 4 天后还剩 16 份，乙单独完成需要 8 天。",true,true],
  ["资料分析","增长率计算","B","C","增长率等于增长量除以基期量。2023 年增长率为（360－300）÷ 300，即 20%。",false,false],
  ["常识判断","科技常识","B","A","水蒸气遇到温度较低的瓶壁，液化形成小水珠。霜是凝华，冰雪消融是熔化，湿衣服晾干是汽化。",false,true],
  ["政治理论","新发展理念","A","D","新发展理念包括创新、协调、绿色、开放、共享。题干强调发展成果由人民共享。",false,false],
];
export function sampleQuestions():Question[] {
  return examples.map(([subject,title,choice,answer,note,starred,mastered],i)=>({
    ...empty,id:"sample"+i,created:Date.UTC(2026,11,16,4)-[0,2,24,27,48,72][i]*3600000,revision:1,
    subject,title,choice,answer,note,starred,mastered,photos:[],demo:i,reviews:mastered?2:0,
  }));
}
const text = [
  ["21. 文化对人的影响，如同春雨一般，","    润物细无声。它常常在________中改变","    着一个人的思维方式和行为习惯。","    填入画横线部分最恰当的一项是："],
  ["62. 从所给的四个选项中，选择最合适的","    一个填入问号处，使之呈现一定的规律性。"],
  ["48. 某工程由甲队单独完成需要12天，","    由乙队单独完成需要18天。两队合作","    4天后，甲队因故离开，剩余工程由乙","    队单独完成，还需要多少天？"],
  ["116. 根据下图，2023 年该市公共图书馆","       图书借阅量比上年增长了百分之几？"],
  ["8. 下列生活现象中，属于液化的是："],
  ["15. 让发展成果更多更公平惠及全体人","    民，使全体人民在共建中有更多获得感，","    体现的是下列哪一项新发展理念？"],
];
const options = [
  ["一蹴而就","立竿见影","潜移默化","一目了然"],
  [],
  ["6 天","8 天","9 天","10 天"],
  ["10%","15%","20%","25%"],
  ["夏天冷饮瓶外壁出现小水珠","深秋的早晨草叶上出现白霜","春天河面上的冰逐渐消融","阳光下晾晒的衣服变干"],
  ["创新发展","协调发展","开放发展","共享发展"],
];
export const sampleText = (i:number)=>text[i].join("")+options[i].join("");
function Shape({n,x,y}:{n:number;x:number;y:number}){
  return <g transform={`translate(${x} ${y})`} stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinejoin="round">
    <rect width="74" height="74"/>
    {n===-1?<text x="37" y="56" stroke="none" fontFamily="serif" textAnchor="middle" fontSize="54" fill="currentColor">?</text>:<>
      <path d="M0 37 37 0 74 37 37 74Z M0 0 74 74 M0 74 74 0"/>
      <path transform={`rotate(${n*90} 37 37)`} d="M0 0H37L0 37Z" fill="currentColor"/>
    </>}
  </g>;
}
function Figure(){
  return <>
    {[0,1,2,3,0,-1].map((n,i)=><Shape key={i} n={n} x={66+i*98} y={112}/>)}
    {[3,1,0,2].map((n,i)=><g key={i}><Shape n={n} x={110+i*133} y={220}/><text x={147+i*133} textAnchor="middle" y="330">{"ABCD"[i]}</text></g>)}
  </>;
}
function Chart(){
  return <g fontSize="21" textAnchor="middle">
    <text x="352" y="120" fontSize="23" fontWeight="bold">2019—2023 年该市图书借阅量（万册）</text>
    <path d="M97 135v134h503" stroke="currentColor" fill="none" strokeWidth="2"/>
    {[165,210,250,300,360].map((n,i)=><g key={i} transform={`translate(${160+i*94} 0)`}>
      <rect x="-25" y={269-n*.29} width="50" height={n*.29} fill="#657887"/>
      <text y={261-n*.29}>{n}</text><text y="295">{2019+i}</text>
    </g>)}
  </g>;
}
export function Paper({i}:{i:number}){
  return <div className={"paper paper"+i}>
    <svg viewBox="0 0 700 360" aria-label={text[i].join("")} role="img" fill="currentColor" fontSize="29" xmlSpace="preserve">
      <g transform={`rotate(${[-.7,.35,-.55,.2,.6,-.3][i]} 350 180)`}>
        {i===0 && <path d="M84 92l175-2" stroke="#f6dc64" strokeWidth="23" opacity=".52"/>}
        {i===5 && <path d="M493 84l152-2" stroke="#f9e07d" strokeWidth="23" opacity=".66"/>}
        {text[i].map((line,j)=><text key={j} x="35" y={(i===4?61:47)+j*46}>{line}</text>)}
        {i===1?<Figure/>:i===3?<Chart/>:null}
        {options[i].map((o,j)=><text key={j}
          x={i===4?77:i===3?56+j*161:[78,380][j%2]}
          y={i===4?123+j*59:i===3?341:(i===5?211:250)+Math.floor(j/2)*56}
        >{"ABCD"[j]}. {o}</text>)}
        <g stroke="#d85141" opacity=".86" fill="none" strokeLinecap="round" strokeWidth="3.3">
          {i===2&&<><path d="M462 54q84 4 150-2 M249 103q80-5 111-3 M74 146q24-3 48-2"/><path d="M78 223c-35 13-15 49 18 38 32-10 17-43-17-36l-10 4"/></>}
          {i===0&&<path d="M322 146q136 3 257 -2"/>}
          {i===4&&<path d="M412 68q81 4 117 0"/>}
        </g>
      </g>
    </svg>
  </div>;
}
