// Keep an identifiable predicate and its argument in each highlighted span.
// A subject, comparison, year or discourse marker alone cannot decide a role.
const background = [
  [3, /\b(?:is|are) (?:an?|two|three|among the) (?:main|major|typical|common|standard|traditional) (?:approaches|methods|ways|techniques|types|forms) (?:to|of|for)\b/i, "引介已有方法或通行分类"],
  [4, /\b(?:it (?:has been|is) (?:suggested|argued|proposed|believed|assumed|well established|well known) that|(?:theories|accounts|models|frameworks|researchers) (?:propose|suggest|assume|argue|predict) that)\b/i, "转述已有观点或理论"],
  [3, /\b(?:has|have) (?:a |an )?(?:limited|finite|fixed|substantial|considerable|great|enormous|significant|growing|unquestionable) (?:capacity|potential|influence|impact|importance|role)\b|\b(?:is|are|has become|have become) (?:an? |one of the |two )?(?:increasingly |broadly |widely )?(?:active|emerging|major|neglected|pervasive|popular|prevalent|common|integral|essential|prominent) (?:approach|concern|method|form|problem|part|tool|topic|area|technique|source|field|challenge|issue)s?\b/i, "介绍对象的性质、普及程度或研究现状"],
  [3, /\b(?:is|are) (?:an? )?(?:part of (?:daily|everyday)|(?:frequently|often|commonly|typically) (?:used|seen|associated|considered)|(?:of )?(?:great |increasing )?importance (?:in|for|to))\b|\b(?:provides?|offers?) (?:important|valuable|essential|useful) (?:information|clues|context) (?:that|for|about|on)\b/i, "说明常见用途或背景关系"],
  [3, /^(?:due to|owing to|with (?:the )?(?:rise|growth|development|advent|increase|rapid))\b[^.!?;]{1,180}\b(?:affects?|creates?|leads? to|poses?|becomes?|has become|have become)\b|^in (?:19|20)\d\d, (?:about |over |approximately )?\d+(?:\.\d+)?\s*% of\b/i, "借助成因或既有统计引出研究背景"],
  [4, /(?:很少|鲜有|尚无)(?:相关)?(?:文献|研究)|(?:如何|能否|是否)[^，。；]{1,35}(?:仍是|尚待|有待|亟待)(?:解决|明确|回答|探讨|研究)|(?:现有|传统|已有)(?:的)?[^，。；]{1,18}(?:难以|无法|存在着?|面临)(?![^。]{0,40}的?问题。?$)/u, "说明已有工作面临的困难"],
  [3, /(?:是|作为)一种[^，。；,]{1,16}(?:偏好|倾向|方式|手段|技术|工具|策略|资源|形式|方法)|(?:是|成为)[^，。；,]{1,15}(?:核心议题|研究热点|基础之一|重要途径|重要组成部分|重要指标|主要因素)|(?:随着|近年来)[^。；]{1,44}(?:日益|逐渐|越来越|不断|迅速|快速发展)/u, "说明概念属性或发展背景"],
];

const objective = [
  [4, /\bwe (?:(?:also|specifically|here|further|systematically|first|therefore|empirically) )?(?:investigat(?:e|ed)|examin(?:e|ed)|explor(?:e|ed)|address(?:ed)?|present|propose|hypothesi[sz]e|seek to|ask whether|test the hypothesis)\b/i, "结合研究主体和问题动词识别任务"],
  [4, /\b(?:this|our|the present|the current) (?:(?:systematic|extensive|comprehensive|present|new) )?(?:study|review|paper|work|article|research|analysis) (?:also |specifically |further )?(?:questions?|tackles?|challenges?|discusses|reviews?|considers?|describes?|summari[sz]es|examines|aims? to|attempts? to|seeks? to|sets? out to)\b/i, "说明论文或综述关注的问题"],
  [4, /^to (?:better |further |systematically )?(?:assess|determine|evaluate|establish|clarify|characteri[sz]e|measure|address|analy[sz]e|investigate|compare|predict|explore|examine|describe|develop|validate|study|review|explain|provide|identify|test|estimate|understand) (?=[a-z0-9])/i, "不定式说明要回答的问题或预期目标"],
  [3, /\b(?:might|may|could) (?:also |directly |positively |negatively )?(?:affect|influence|predict|mediate|moderate) (?:the|their|its|this|our|whether|how)\b/i, "提出尚待检验的关系"],
  [5, /^(?:为了?|以期)(?:能够|进一步|更好地?|充分地?|全面地?|深入地?|系统地?|有效地?)?(?:把握|掌握|理解|了解|比较|分析|评估|评价|识别|研究|探究|验证|检验|阐明|判断|揭示|解决|预测|考察|测度|明确|探明|厘清|刻画)(?=..)/u, "目的状语说明研究意图"],
  [4, /^(?:解决|旨在解决|为了解决)(?=.{2,90}(?:困难|问题|难题|不足))|^(?:分别(?:在[^，。；;]{1,32}下)?|进一步|系统地?)?(?:探测|探讨|考察|探究|评估|评价|明确|检验|分析|比较|阐明|揭示|研究)(?=[^，,。；;]{2,55}(?:影响|关系|模式|机制|作用|变化|特征|差异|效应|现状|是否|如何|价值|可行性|效果))/u, "指出拟回答的问题或拟解决的困难"],
  [4, /^(?:本文|本研究|本工作|我们)(?:主要|分别|重点|系统|进一步)?(?:分析|提出|探明|构建|提出了|讨论|阐述|探讨|揭示|聚焦于?)(?=[^，,。；;]{1,38}(?:影响|联系|假设|特征|机制|方案|框架|问题|差异|关系|效应))/u, "研究主体引出分析目标"],
];

const methods = [
  [4, /\b(?:has|have|had) been (?:(?:independently|systematically|randomly|separately) )?(?:conducted|performed|measured|analy[sz]ed|collected|recorded|calculated|assessed|evaluated|estimated|administered|selected)\b/i, "完成时被动语态交代研究步骤"],
  [4, /\b(?:this|our|the present) (?:study|research|review|work|experiment) (?:used|adopted|employed|applied|utili[sz]ed|involved|included|was based on)\b|\b(?:we|the authors) (?:use|employ|apply|collect|conduct|build|train|implement|simulate|measure|calculate|adopt|perform|construct|design|combine) (?:an? |the |data |two )/i, "研究主体描述所用方案"],
  [4, /^(?:by )?using (?:[^,;.!? ]+ ){0,5}(?:data(?:sets?)?|images?|samples?|records?|questionnaires?|tools?|methods?|techniques?|scales?|models?|algorithms?|tests?|regression|surveys?|analysis|measurements?|interviews?|observations?|databases?)\b/i, "工具状语交代数据或方法"],
  [4, /\b(?:across|in) (?:\d+|one|two|three|four|five|six|several|multiple) (?:experiments?|trials?|sessions?|studies), we [a-z-]+ [^.;!?]{1,90}?\bby \w+ing\b|\b(?:evaluates?|examines?|tests?|trains?|compares?|evaluated|tested|trained) [^.;!?]{2,90}? (?:on|using|with) (?:[a-z0-9-]+ ){0,4}(?:datasets?|benchmarks?|corpora|samples?)\b/i, "说明实验操作与数据条件"],
  [4, /\b(?:was|were) (?:also |first |then |subsequently )?(?:estimated|calculated|computed|implemented|obtained|derived|generated|constructed|extracted|fitted|built|developed|designed|examined|tested|determined|processed|used|applied) (?:for|to (?!be\b)|by|via|from|with|using|in|on|as (?:a|an|the)\b)/i, "交代处理过程、用途或数据来源"],
  [4, /(?:利用|运用|使用|借助|基于|通过|结合|选取|采用)(?:了)?[^。；;，,]{1,26}?(?:提取|反演|计算|进行|测算|构建|建模|拟合|获取|模拟|表征|融合|估算|采集|处理|训练|预测|分析|识别|编码|测量|融入|操纵|校正)(?!结果|表明|显示|发现)/u, "说明工具、材料和操作的组合"],
  [4, /(?:以[^，,。；;]{2,44}为(?:数据源|样本|案例地|案例区|研究区|研究区域|研究样本|研究材料)|(?:结合|利用|采集|获取|收集|^(?:同时|并)?[用以])[^，,。；;]{1,35}(?:数据|影像|游记|资料|样本|文献|语料|问卷|记录|文本)|(?:最后|随后|进而|再)?(?:加入|引入|设置|添加)[^，,。；;]{1,20}(?:模块|变量|任务|条件|线索|指标|环节|因子))/u, "交代数据来源、实验条件或处理组件"],
  [4, /(?:对[^，。；,;]{2,36}进行(?:了)?(?:调查|测评|分析|评估|比较|测试|检验|分类|训练|测量|统计|实验|试验|测定|处理|编码|提取|访谈|计算|模拟)|(?:研究|实验)(?:内容)?包括[^，,。；;]{1,18}(?:估算|测定|计算|分析|采集|提取|测量))/u, "说明研究对象及具体操作"],
];

const observations = [
  [4, /\b(?:indicates?|shows?|reveals?) that (?:the |a )?(?:highest|lowest|largest|smallest|peak|maximum|minimum|average) (?:[\w-]+ ){0,3}(?:values?|levels?|rates?|scores?|temperatures?)\b/i, "给出观测指标的极值或平均水平"],
  [4, /\d+(?:\.\d+)?\s*(?:[ckm]m|km²|m²|ha|kg|ms|°C|%)[^;!?]{0,105}?\b(?:was|were) (?:measured|estimated|observed|recorded|determined|found)\b/i, "测得具体数值并报告单位"],
  [4, /\b(?:is|are|was|were|has been|have been) (?:also |consistently |mainly )?(?:observed|found|identified|detected|located|concentrated|recorded) (?:in|at|on|during|among|across|between|near|for|within)\b|\bit (?:is|was|has been) (?:found|observed|determined|shown|demonstrated) that\b/i, "报告观察到的对象、时段或分布"],
  [4, /\b(?:index|diagram|curve|map|difference|distribution|plot|pattern|trend|analysis|estimate|comparison|figure|table|model) (?:also |further )?(?:shows?|showed|reveal(?:s|ed)?|indicat(?:es|ed)|demonstrat(?:es|ed)|suggests?) (?:that|an?|the|higher|lower|more|less|increased|decreased)\b/i, "图表、指标或分析指向具体发现"],
  [4, /\b(?:is|are|was|were) (?:consistently |generally |much |slightly |substantially )?(?:higher|lower|greater|larger|smaller|more frequent|less frequent) (?:at|during|than|in|among|for|compared|across)\b|\b(?:showed|exhibited|experienced|had) (?:a |an )?(?:significantly |much )?(?:higher|lower|greater|smaller|larger|stronger|weaker|fewer) [a-z-]+\b/i, "报告分组或条件间的比较"],
  [4, /\b(?:difference|value|level|rate|score|ratio|index|mean|median|temperature|range|peak) (?:[\w'-]+ ){0,8}(?:is|was|reached|averaged|stood at) [−+-]?\d+(?:\.\d+)? *(?:%|°[cf]|mm|ms|km|s\b|points?\b)|\b(?:MD|SMD|RR|OR|HR|WMD|AUC|I2|r|z|F|t) *= *[−+-]?\d+(?:\.\d+)?/u, "测量或统计指标有具体数值"],
  [4, /\b(?:results? of (?:this|our|the) (?:study|analysis) (?:is|was|are|were) that|there (?:has|have) been (?:a |an )?(?:continuous|gradual|significant|steady|marked) (?:fluctuation|increase|rise|change|decrease|decline)|(?:certainty|quality of evidence) was (?:very )?(?:low|moderate|high)|(?:trials|studies|RCTs|articles|papers|records) (?:[^.;!?]{0,64} )?were included)\b/i, "报告研究发现、筛选结果或证据等级"],
  [4, /(?<!可|能|能够|可以)(?:逐渐|不断|大幅|逐步|持续|明显|显著|迅速|显著地|整体|总体)(?:上升|升高|下降|增长|扩大|降低|减少|增加|增强|减弱|变化|领先|改善|受到)|(?:呈现出?|表现出?)(?:明显的?|较强的?|一定的?|显著的?)?(?:一致性|差异性|异质性|不均匀性|空间差异)|(?:主要集中在|由[^，。；;,]{1,15}变为|(?:变化|扩张|增长|下降)最为)/u, "报告方向、幅度或分布变化"],
  [4, /(?:存在|产生|出现|未见|观察到|表现出)(?:了)?[^。；;，,]{0,8}(?:效应|显著差异)|(?:作用|效应|差异)(?:并)?(?:不受|消失|减弱|增大|增强|显著|不显著|更强|明显)|(?:组|条件|样本)[^，。；;,]{0,18}(?:表现|反应|得分|水平|速率)(?:更|较)[高低好慢快差]/u, "报告某个条件下的效应或比较"],
  [4, /(?:占(?:比)?|比例|比率|面积|比重|水平|幅度|数值|长度|范围)(?:[^，。；;]{0,12}?)(?:为|达|达到|的|上升至|下降至|分别为)\s*\d+(?:\.\d+)?\s*(?:[%％]|倍|个|米|km|℃)|(?:高于|低于|上升|升高|下降|降低|提高|减小|减少|增加)(?:了|至)?\s*\d+(?:\.\d+)?\s*(?:℃|°C|km|mm|cm)/iu, "报告比例、实测范围或测量差值"],
];

const interpretation = [
  [5, /\b(?:these|the|our|those) (?:findings|results|observations|data|analyses) (?:also |further |strongly )?(?:favou?r|corroborate|lend support to|are consistent with|point to|provide evidence for|confirm|reinforce|challenge|validate|extend) (?:an?|the|previous|existing|earlier|current|our|this|that|their)\b/i, "用研究发现支持或修正已有解释"],
  [4, /^(?:which (?:suggests|implies|means)|suggesting|implying|highlighting|indicating) (?:that|an?|the|how|why|their)\b/i, "据前述发现推论含义"],
  [5, /^(?:因此|因而|据此|由此|所以)[，,]?\s*(?!本研究|我们|本文)(?=[^。！？；;]{2,56}(?:反映|意味着|表明|证明|可见|说明|应当|需要|有必要|可以|能够|有助于|可作为|为.{1,16}提供|建议|具有|是))/u, "从前文推出含义或建议"],
  [5, /(?:证明|证实|验证)了?(?=[^，,；;。]{1,46}(?:有效性|可行性|实用性|优越性|适用性|可靠性|合理性|有效(?:提升|改善|促进|降低|提高)|可作为|有助于))|(?:支持|印证|验证|证实)了?(?:这一|上述|该|这一研究的)?[^，。；;,]{0,14}(?:理论|假设|观点|解释|猜想)/u, "根据验证结果评价方法或理论"],
  [5, /^(?:研究|实验|分析)?结果(?:表明|揭示|说明|显示)[,，:：]?\s*[^。！？；;]{1,70}?(?:是基于|机制|相互竞争|受[^，,。]{1,20}(?:调控|调节)|通过[^，,。]{2,18}实现|起决定性作用|决定了|意味着|有利于|有助于|可以作为|具有[^，,。]{0,8}意义)/u, "从现象概括机制、作用或意义"],
  [4, /(?:模式|选择|行为|过程|分配|表现)(?:是基于|取决于|依赖于|受(?:到)?[^。；，,]{1,22}(?:调节|调控))|(?:机制|过程)(?:在于|是指|表现为)[^，,。；;]{2,12}(?:通过|依赖|基于)/u, "解释现象所依赖的过程或机制"],
];

const application = [
  [2, /(?:可能具有|有着|具有)(?:一定的?|潜在的?)?(?:推广|参考|应用|实践|理论)价值|\b(?:may|might|could) (?:also )?(?:prove useful|have implications|be of value|be relevant) (?:for|to|in)\b/i, "提出可能的价值，需结合前文核对"],
  [4, /\b(?:future|further|subsequent) (?:research|studies|investigations|work|trials) (?:can|might|may|must|needs? to|ought to)|\b(?:it is (?:therefore )?(?:recommended|advisable|necessary|important) (?:to|that)|we (?:therefore )?recommend (?:that|using|the)|(?:researchers|practitioners|policy ?makers) should)\b/i, "提出应用建议或后续方向"],
  [4, /\b(?:will|would|might|should) (?:also |further )?(?:help|inform|guide|enable|facilitate|contribute to|provide a basis for|improve|benefit)\b|^(?:which|that) (?:will|may|can|could) be (?:useful|helpful|valuable|beneficial) (?:for|to|in)\b/i, "指出研究的预期用途或贡献"],
  [4, /\b(?:is|are|be|seems?|appears?|proved to be) (?:a |an )?(?:more |most |particularly |especially |highly )?(?:appropriate|suitable|applicable|helpful|promising|useful|effective|valuable|beneficial) (?:for|in|to|as)\b|\b(?:are|represent|remain) the (?:most |strongest |best )?(?:\w+ ){0,3}candidates? for\b/i, "评价适用性或应用前景"],
  [4, /\b(?:is|are) not limited to [^.;!?]{2,54} but (?:also |has |have |can |extends?)|\b(?:provide|offer|yield|produce)s? (?:statistically |empirically )?(?:robust|strong|convincing|clear|compelling|valuable) (?:evidence|support|improvements?|benefits?)\b/i, "概括发现的适用范围或总体意义"],
  [4, /(?:据此|为此|本研究|我们|本文|笔者)?建议(?:进一步|将|加强|开展|采用|重视|建立|在|对|从|应)|(?:可为|为)[^，。；,;]{1,32}(?:提供|奠定)(?:了)?(?:一定的?|重要的?|新的?|有益的?)?(?:理论|实践|决策|科学|方法|技术)?(?:依据|参考|借鉴|支撑|基础|指导|启示)|(?:可用于|适用于|可作为)[^。，,；;]{1,14}(?:评价|评估|检测|诊断|预测|指导|指标|方案|工具|手段)/u, "建议具体做法或概括研究价值"],
];

// A generic report lead-in carries less information than its complement.
// Do not turn a measured effect into a theory merely because it is discussed.
const measured = /\d\s*(?:[%％]|个百分点|倍|℃)|[Pp]\s*[<=>≤≥]|显著(?:高于|低于|提高|降低|上升|下降)|\b(?:higher|lower|greater|smaller) than\b/u;

export function weighCue(prose, category, quote, points) {
  if (category === "RESULTS" && /^(?:我们|研究者|作者|本文|本研究)?认为/u.test(prose) &&
      !measured.test(prose) && /(?:正向|负向|积极|消极)/u.test(quote)) return 2;
  if (category === "BACKGROUND" && /(?:capacity|potential|importance)$/i.test(quote) &&
      /\bit (?:is|was|has been) (?:found|observed|determined|shown|demonstrated) that\b/i.test(prose)) return 1;
  if (category === "RESULTS" && /^(?:研究|实验|分析)?结果(?:表明|揭示|说明|显示)$/u.test(quote) &&
      !measured.test(prose) && interpretation.some(([, pattern]) => pattern.test(prose))) return 2;
  if (category === "CONCLUSIONS" && measured.test(prose) &&
      /^(?:这(?:一|些)?|上述|本研究|研究)?结果(?:表明|揭示|说明|显示)[,，:：]?/u.test(quote)) return 1;
  if (category === "BACKGROUND" && /^(?:呈现|表现)/u.test(quote) &&
      /^(?:[（(]?[一二三四五六七八九十\d]+[）)、.]|[①-⑳]|(?:研究|实验)?结果(?:显示|表明|发现))/.test(prose)) return 1;
  return points;
}

export const constructionRules = {
  abstract: {
    BACKGROUND: background, OBJECTIVE: objective, METHODS: methods, RESULTS: observations,
    CONCLUSIONS: [...interpretation, ...application],
  },
  paper: {
    INTRODUCTION: [...background, ...objective], METHODS: methods, RESULTS: observations,
    DISCUSSION: interpretation, CONCLUSIONS: application,
  },
  paragraph: {EVIDENCE: observations, EXPLANATION: interpretation, SUMMARY: application},
};
