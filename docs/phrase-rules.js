// Combine predicates with their subjects, complements or units. A lone number,
// experiment ID, method name or comparative adjective is not a writing role.
const definition = [
  [4, /\b(?:refers? to (?:the|a|an|how|when|what)|(?:is|are) (?:commonly |generally |typically |often )?(?:defined|characteri[sz]ed|conceptuali[sz]ed|described|known) (?:as|by)|(?:is|are) (?:a|an) (?:\w+[- ]){0,3}(?:process|mechanism|phenomenon|construct|disorder|condition) (?:that|in which|whereby|of))\b/i, "定义概念或描述典型特征"],
];

const context = [
  ...definition,
  [4, /\b(?:has|have|is|are) (?:(?:long |often |largely )?been )?(?:(?:largely|relatively|widely|often|frequently|mostly|long) )?(?:neglected|overlooked|understudied|underexplored|underrepresented|unresolved|not yet (?:known|understood|explored|established))\b|\b(?:remains?|is|are) (?:relatively |largely |still |not yet )?(?:unexplored|unresolved|controversial|inconclusive|elusive|uncertain|to be (?:seen|determined|clarified|established))\b|\b(?:remains?|is|are) (?:less|not yet|not) well understood\b/i, "指出尚未解决的问题"],
  [4, /\b(?:research|evidence|knowledge|literature|data) (?:on|about|regarding|concerning) [^.;!?]{1,72} (?:is|are|remains?|has been) (?:still |relatively )?(?:limited|scarce|sparse|mixed|inconclusive|lacking)\b|\b(?:has|have) (?:received (?:relatively )?little attention|yet to be (?:studied|examined|tested|determined|explored))\b|\b(?:paucity|scarcity|dearth|shortage) of (?:empirical )?(?:research|studies|evidence|data)\b/i, "说明现有研究或证据不足"],
  [3, /\b(?:interest (?:of|among) (?:many )?researchers|(?:growing|increasing|considerable|renewed) interest in|has emerged as (?:a|an)|(?:is|are) (?:rapidly |gradually )?(?:shifting|moving|transitioning) from)\b/i, "介绍研究动向或关注度"],
  [2, /\b(?:may|could|can) offer (?:new |valuable |important |novel )?insights? into\b/i, "提出值得研究的切入点"],
];

const purpose = [
  [5, /\b(?:this|our|the present) (?:study|paper|research|work), (?:therefore|thus|accordingly|consequently|in turn|in particular), (?:has |had )?(?:aims?|aimed|seeks?|sought|tried|attempts?|attempted|sets? out) to\b/i, "研究主体与目的动词之间有衔接语"],
  [5, /\b(?:this|our|the present|the current) (?:study|paper|article|work|research|analysis)(?:, [^.!?;]{1,110},| \([^()!?;]{1,90}\)|\s*[—–][^—–.!?;]{1,110}[—–])\s*(?:aims?|aimed|seeks?|sought|intends?|was designed) to\b/i, "插入说明后陈述研究目的"],
  [5, /\b(?:we|(?:this|the|our|the present) (?:study|paper|article|work|research)|the authors?) (?:has |have )?(?:tried|attempted|attempts?|endeavou?red) to (?:(?:better|further|more|systematically|empirically|accurately|precisely) ){0,2}(?:analy[sz]e|explore|determine|understand|assess|identify|evaluate|examine|investigate|explain|establish|address|clarify|compare|test|answer|develop)\b/i, "说明尝试解决的问题"],
  [4, /\b(?:the present|the current|this|our) (?:study|paper|article|research|work) (?:specifically |further |also )?(?:seeks to|focus(?:es|ed) on|sets? out to|was undertaken to|is intended to|investigat(?:es|ed)|examin(?:es|ed)|explor(?:es|ed)|analy[sz](?:es|ed)|test(?:s|ed) whether|assess(?:es|ed))\b|^(?:here|in (?:the present|the current|our) (?:study|work|paper)),? we (?:investigated?|examined?|explored?|test(?:ed)?|proposed?|assess(?:ed)?|address(?:ed)?|analy[sz]ed?|present(?:ed)?)\b/i, "引出本文的研究任务"],
  [4, /\b(?:stud(?:y|ies)|experiments?) (?:\d+[a-z]?|one|two|three|four)(?: (?:and|&) (?:\d+[a-z]?|two|three|four))? (?:investigated|examined|tested|explored|assessed) (?:how|whether|why|the effect|the role|the impact)\b/i, "说明分项研究的问题"],
];

const methods = [
  [4, /\b(?:participants|students|volunteers|subjects|adults|patients|respondents|children|individuals|adolescents|teachers|readers|workers|undergraduates|graduates|speakers|users) (?:\([^()]{1,64}\) )?(?:participated in|took part in|were (?:asked|instructed|required|invited|included|selected) to|were included in (?:this|the|our) (?:study|analysis|sample))\b|\b(?:all|each of the) (?:\d+ )?(?:participants|subjects|students|respondents) (?:filled out|undertook|took|answered|completed)\b|\b(?:participated|took part) in (?:the |a |an |this |our )?(?:study|experiment|trial|survey|research|interview|task)s?\b/i, "说明参与者及所做任务"],
  [4, /\b(?:eligible (?:studies|articles|trials|participants) (?:were|included|met|had)|(?:inclusion|eligibility|exclusion) criteria|(?:searched|screened|reviewed) (?:the )?(?:databases|records|articles|studies|abstracts|literature)|(?:articles|studies|trials|reports) (?:were )?(?:eligible for|screened for|selected for) (?:inclusion|review|analysis))\b/i, "交代筛选过程或纳入标准"],
  [4, /\b(?:data|responses|samples|observations|records|images|information) (?:were |was )?(?:drawn|gathered|sourced|taken|retrieved|collected|derived|obtained|extracted) (?:from|using|via|through|between|by|at)\b(?![^.!?;]{0,75}, (?:aims?|aimed|shows?|showed|seeks?|was designed to)\b)|(?<!findings, |results, |study, |paper, )\b(?:using|based on|drawing on) (?:the |a |an )?(?:longitudinal |cross-sectional |survey |panel |administrative |archival )?(?:data(?:set)?|records|responses|sample) (?:from|of|collected|obtained|covering)\b/i, "说明样本来源或数据采集方式"],
  [4, /\b(?:we (?:employed|ran|adopted)|(?:stud(?:y|ies)|experiments?) (?:\d+[a-z]?|one|two|three|four) (?:used|employed|adopted|involved|included)) (?:the|an?|two|three|four|\d+)\b|\b(?:was|were) (?:assessed|evaluated|estimated|quantified|measured|tested|computed|calculated|examined|investigated|recorded) (?:with|using|by|via|through)\b/i, "交代实验方案或测量手段"],
];

const outcomes = [
  [5, /\b(?:none of (?:the|these|those|our) (?:\w+ ){1,4}(?:improved|reduced|increased|affected|enhanced|changed)|(?:but |however,? )?did (?:not )?(?:improve|reduce|increase|affect|enhance|change) (?:both |the )?(?:prediction|discrimination|accuracy|recall|performance|scores?|outcomes?|response|agreement))\b/i, "报告观察到或未观察到的变化"],
  [4, /\b(?:increased|rose|fell|decreased|declined|dropped|grew|improved|changed) (?:\w+ly )?by (?:about |around |approximately |nearly )?\d+(?:\.\d+)?\s*(?:ms|seconds?|minutes?|points?|cm|km|kg|mm|mg|mmHg|percent)\b/i, "报告带单位的实际变化量"],
  [4, /\b(?:response time|reaction time|scores?|error|accuracy|latency|rate|amplitude|speed|duration) (?:was|were) (?:dramatically|substantially|markedly|significantly|considerably) (?:reduced|increased|decreased|improved|shortened|prolonged)\b/i, "描述实测指标变化的方向和幅度"],
  [5, /\b(?:findings|results)(?: (?:of|from) (?:[\w'-]+ ){1,8}|, [^.!?;,]{1,90}, )(?:show(?:ed|s)?|reveal(?:ed|s)?|demonstrat(?:ed|es|e)|confirm(?:ed|s)?|indicat(?:e|ed|es))\b/i, "结合研究来源报告发现"],
  [5, /\b(?:stud(?:y|ies)|experiments?) (?:\d+[a-z]?|one|two|three|four)(?: (?:and|&) (?:(?:study|experiment) )?(?:\d+[a-z]?|two|three|four))? (?:also |further |consistently |both )?(?:found|showed|revealed|demonstrated|confirmed|replicated|indicated)\b|\b(?:showed|revealed|yielded|produced) (?:a |an )?(?:consistent|similar|significant|comparable|opposite|stronger|larger|smaller|positive|negative) (?:effects?|patterns?|results?|associations?|correlations?|differences?|trends?|improvements?|increases?|decreases?)\b/i, "报告实验发现或一致的效应"],
  [5, /\b(?:effects?|associations?|(?<!no |no significant |no statistically significant )differences?|correlations?|improvements?|changes?|fewer errors|higher scores|lower scores) (?:of |in |on |between |for |among )?(?:[\w'-]+ ){0,7}(?:was|were) (?:also |consistently |not )?(?:observed|found|detected|significant|evident|identified|confirmed)\b|\b(?:there (?:was|were)|showed|revealed) (?:a |an )?(?:no |significant |positive |negative |main |interaction ){1,3}(?:effects?|associations?|correlations?|differences?|interactions?)\b/i, "报告效应、组间差异或未观察到的效应"],
  [5, /\b(?:was|were|is|are) (?:not )?(?:(?:significantly|positively|negatively|inversely|strongly|weakly|independently) ){1,3}(?:correlated|related|associated|linked|connected) (?:to|with)\b|\b(?:partially|fully|completely|significantly|positively|negatively|inversely) (?:mediated|moderated|predicted|affected|influenced|correlated|explained|contributed to)\b|\b(?:mediated|moderated) the (?:association|relationship|effect|link)\b|\b(?:was|were) (?:a |an )?(?:significant|independent|positive|negative) predictors? of\b/i, "报告关联方向、中介或调节效应"],
  [4, /\b(?:more|less) (?:significantly|strongly|frequently|rapidly|accurately|effectively) than\b|\b(?:performed|scored|responded|improved) (?:significantly |substantially )?(?:better|worse|higher|lower|faster|slower|more|less) than\b|\b(?:higher|lower|greater|smaller|larger|fewer) (?:\w+ ){1,4}than (?:the |those |in )/i, "比较两组的表现或变化幅度"],
  [5, /\b(?:was|were) (?:measured|estimated|calculated|determined|recorded|reported|found) (?:as|at(?! \d+(?:\.\d+)? (?:days?|weeks?|months?|years?)\b)|to be) (?:approximately |about )?[+−-]?\d+(?:\.\d+)?(?:\s*%)?|\b\d+(?:\.\d+)?\s*% (?:vs\.?|versus|compared (?:with|to)) \d+(?:\.\d+)?\s*%/i, "报告具体测量结果或比例比较"],
  [4, /\b(?:difference|coefficient|hazard ratio|odds ratio|relative risk|effect size|total score|total value|ratio) (?:of (?:\w+ ){1,5})?(?:was|were|equaled|reached|=) [−+-]?\d+(?:\.\d+)?(?:\s*%)?|\b(?:OR|HR|RR|AUC|SD|SE|r|d|t|F)\s*=\s*[−+-]?\d*\.\d+\b/u, "报告统计量及其数值"],
  [4, /\b(?:response time|reaction time|duration|latency|speed|temperature|weight|length|distance|error|dose|concentration|diameter|volume|mass|height|width|amplitude|pressure|delay) (?:was|were|reached|averaged|of|=) [−+-]?\d+(?:\.\d+)?(?: ?± ?\d+(?:\.\d+)?)? ?(?:ms|s|seconds?|minutes?|hours?|days?|years?|°C|mg|g|kg|mm|cm|m|km|mmHg|ml|μm|nm|Hz|μV|dB)\b/i, "报告带单位的测量值"],
  [5, /\b(?:increased|decreased|improved|declined|rose|fell|dropped|doubled) (?:significantly|markedly|substantially|considerably)\b/i, "报告已观察到的显著变化"],
  [4, /\b\d+(?:\.\d+)?\s*% of (?:the |all )?(?:[\w-]+ ){1,4}(?:reported|experienced|showed|achieved|met|developed|agreed|preferred|responded|improved|had)\b/i, "报告观察对象中出现某种情况的比例"],
];

const inference = [
  [5, /\b(?:findings|results) (?:of|from) (?:[\w'-]+ ){1,8}(?:suggest|imply|highlight|underscore|support)\b/i, "根据实验结果解释含义"],
];

const value = [
  [5, /\b(?:holds?|have|has|carry|carries) (?:important|significant|practical|theoretical|clinical|policy|broad|far-reaching) implications\b|\b(?:holds?|shows?|showed) (?:considerable |great |significant )?promise(?: for| as| in)?\b|\b(?:promising |viable |potential |suitable |strong )?candidates? for (?:implementation|deployment|translation|adoption|future research|further (?:testing|evaluation|development))\b/i, "说明应用前景或实践意义"],
  [4, /\b(?:our|these|the present|this) (?:study|studies|work|findings|results|analysis) (?:may |could |can )?(?:offers?|provides?|yields?) (?:a |an )?(?:novel |new |valuable |important |useful |empirical |theoretical )?(?:insights?|evidence|framework|basis|perspective|approach|support|guidance|reference|foundation)\b|\b(?:may|can|could) be (?:useful|beneficial|effective|valuable|promising) (?:for|in|as|to)\b/i, "阐明研究贡献或可能用途"],
];

export const phraseRules = {
  abstract: {
    BACKGROUND: context, OBJECTIVE: purpose, METHODS: methods, RESULTS: outcomes,
    CONCLUSIONS: [...value, ...inference],
  },
  paper: {
    INTRODUCTION: [...context, ...purpose], METHODS: methods, RESULTS: outcomes,
    DISCUSSION: inference, CONCLUSIONS: value,
  },
  paragraph: {
    TOPIC: definition, EVIDENCE: outcomes, EXPLANATION: inference, SUMMARY: value,
  },
};
