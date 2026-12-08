// Simplified Chinese strings for the UI. Keys are the exact English the screens render (trimmed, single spaces).
// Keys may hold {d} (a date), {n} (a number or $amount) or {c} (a country); values reuse them in reading order,
// or by position ({d2}, {n1}) when Chinese word order differs. Official terms (F-1, OPT, I-20, DSO...) stay English.
import { RULES } from "../data/rules.js";

/* ---------- dates ---------- */
const MONTH_NUM = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const WEEKDAY = { mon: "一", tue: "二", wed: "三", thu: "四", fri: "五", sat: "六", sun: "日" };

/** "Dec 12" -> "12月12日", "Dec 12, 2026" -> "2026年12月12日", "December 2026" -> "2026年12月", "Tuesday, December 8" -> "12月8日 星期二". */
export function zhDate(s) {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (iso) return `${Number(iso[1])}年${Number(iso[2])}月${Number(iso[3])}日`;
  const m = /^(?:([A-Z][a-z]+), )?([A-Z][a-z]+)(?: (\d{1,2}))?(?:,? (\d{4}))?$/.exec(s);
  const month = m && MONTH_NUM[m[2].slice(0, 3).toLowerCase()];
  if (!month) return s;
  let out = `${m[4] ? `${m[4]}年` : ""}${month}月${m[3] ? `${m[3]}日` : ""}`;
  const w = m[1] && WEEKDAY[m[1].slice(0, 3).toLowerCase()];
  if (w) out += m[1].length > 3 ? ` 星期${w}` : ` 周${w}`;
  return out;
}

/** "3:56 PM" -> "下午3:56". */
export function zhTime(s) {
  const m = /^(\d{1,2}):(\d{2})\s*([AP]M)$/i.exec(String(s).trim());
  if (!m) return s;
  return `${m[3].toUpperCase() === "AM" ? "上午" : "下午"}${m[1]}:${m[2]}`;
}

/* ---------- countries (passport and trip pickers) ---------- */
export const COUNTRY_ZH = {
  Bangladesh: "孟加拉国", Brazil: "巴西", Canada: "加拿大", China: "中国", Colombia: "哥伦比亚", France: "法国",
  Germany: "德国", "Hong Kong": "香港", India: "印度", Indonesia: "印度尼西亚", Iran: "伊朗", Japan: "日本",
  Korea: "韩国", Malaysia: "马来西亚", Mexico: "墨西哥", Nepal: "尼泊尔", Nigeria: "尼日利亚", Pakistan: "巴基斯坦",
  Philippines: "菲律宾", "Saudi Arabia": "沙特阿拉伯", Singapore: "新加坡", Taiwan: "台湾", Thailand: "泰国",
  Turkey: "土耳其", "United Kingdom": "英国", Vietnam: "越南", Bahamas: "巴哈马",
};

/* ---------- official rules (titles and summaries keep their English on hover) ---------- */
const RULE_ZH = {
  "Post-completion OPT filing window": "毕业后 OPT 申请窗口",
  "File Form I-765 no earlier than 90 days before and no later than 60 days after your program end date.":
    "最早在项目结束日期前 90 天、最晚在项目结束日期后 60 天内递交 I-765 表。",
  "File I-765 within 30 days of your DSO's OPT recommendation": "DSO 录入 OPT 推荐后 30 天内递交 I-765",
  "USCIS must receive your OPT application within 30 days after the DSO enters the recommendation in SEVIS.":
    "DSO 在 SEVIS 中录入推荐后，USCIS 必须在 30 天内收到你的 OPT 申请。",
  "OPT unemployment limit: 90 days total": "OPT 失业天数上限：累计 90 天",
  "On post-completion OPT you may be unemployed for at most 90 days in total (150 with STEM OPT).":
    "毕业后 OPT 期间，累计失业最多 90 天（STEM OPT 为 150 天）。",
  "STEM OPT extension filing": "STEM OPT 延期申请",
  "File up to 90 days before your OPT EAD expires, and within 60 days of the DSO's STEM recommendation.":
    "最早可在 OPT EAD 到期前 90 天递交，并须在 DSO 出具 STEM 推荐后 60 天内递交。",
  "60-day grace period after completion": "完成学业后的 60 天宽限期",
  "After your program (or OPT) ends you generally have 60 days to leave, transfer, or change status.":
    "项目（或 OPT）结束后，你通常有 60 天时间离境、转学或变更身份。",
  "Report a new address within 10 days": "10 天内报告新地址",
  "Tell your DSO about any address or name change within 10 days so SEVIS is updated.":
    "地址或姓名如有变更，须在 10 天内告知 DSO，以便更新 SEVIS。",
  "I-20 travel signature": "I-20 旅行签名",
  "A DSO travel signature is generally valid 12 months (6 months while on post-completion OPT).":
    "DSO 的旅行签名一般有效 12 个月（毕业后 OPT 期间为 6 个月）。",
  "Stay enrolled full time": "保持全日制注册",
  "Undergraduates must carry at least 12 units each term unless the DSO approves a reduced course load first.":
    "本科生每学期须修满至少 12 个学分，除非事先获得 DSO 批准减少课程量。",
  "CPT must be authorized before day one": "CPT 必须在入职第一天前获批",
  "You cannot start an internship on CPT until your DSO authorizes it in SEVIS. No backdating.":
    "DSO 在 SEVIS 中批准 CPT 之前，不能开始 CPT 实习，也不能追溯生效。",
  "On-campus work: 20 hours per week in session": "校内工作：学期内每周最多 20 小时",
  "On-campus jobs may not exceed 20 hours a week while school is in session.": "学期期间，校内工作每周不得超过 20 小时。",
  "Form 8843 (every F-1 student, even with zero income)": "Form 8843（每位 F-1 学生都要交，零收入也一样）",
  "Attach Form 8843 to your 1040-NR (April 15). With no U.S. income, many schools cite June 15.":
    "将 Form 8843 附在 1040-NR 中一并提交（4 月 15 日截止）。没有美国收入的，许多学校给出的截止日期是 6 月 15 日。",
  "Form 1040-NR due if you had U.S. wages": "有美国工资收入须递交 1040-NR",
  "File Form 1040-NR by April 15 if you received wages subject to U.S. withholding.":
    "如果你领取过需在美国预扣税款的工资，须在 4 月 15 日前递交 1040-NR。",
  "FAFSA: F-1 students are not eligible": "FAFSA：F-1 学生不符合资格",
  "Federal student aid is not available on an F-1 visa. Focus on institutional and private scholarships.":
    "持 F-1 签证无法获得联邦学生资助。请重点申请学校和私人奖学金。",
  "H-1B cap registration (usually March)": "H-1B 抽签注册（通常在 3 月）",
  "Your employer registers you in a March window. FY 2027 ran March 4-19, 2026; FY 2028 dates not announced.":
    "由雇主在 3 月的窗口期为你注册。FY 2027 的注册期是 2026 年 3 月 4 日至 19 日；FY 2028 的日期尚未公布。",
  "Passport valid 6 months past re-entry": "护照有效期须比入境日多出 6 个月",
  "To re-enter, your passport must be valid at least six months after the re-entry date, unless your country is on ICE's exemption list (then it only has to be current).":
    "重新入境时，护照须在入境日之后仍有至少六个月有效期；如果你的国家或地区在 ICE 豁免名单上，则只需入境时有效。",
  "Valid F-1 visa stamp to return from abroad": "从海外返美须持有效 F-1 签证",
  "An expired visa is fine while you stay in the U.S. To come back from a trip home, you need a valid visa (unless automatic revalidation applies).":
    "人在美国期间，签证过期没有关系。但出境后要返回美国，就需要有效签证（适用签证自动重新生效的情况除外）。",
  "Automatic visa revalidation (under 30 days, nearby countries)": "签证自动重新生效（30 天以内、邻近国家）",
  "Trips under 30 days to Canada, Mexico or adjacent islands can use an expired visa, with a valid I-20 and an unexpired I-94.":
    "前往加拿大、墨西哥或邻近岛屿且不超过 30 天的行程，可凭过期签证返美，但须持有效 I-20 和未过期的 I-94。",
  "Abroad 5 months or less": "离境不超过 5 个月",
  "F-1 students generally may re-enter after travel of five months or less; longer absences can require a new I-20.":
    "F-1 学生离境五个月或以内一般可以重新入境；离境更久可能需要新的 I-20。",
};
export const RULE_TEXT = new Set(RULES.flatMap((r) => [r.title, r.summary]).filter((s) => RULE_ZH[s]));

/* ---------- everything else ---------- */
const UI = {
  "Check the details and fill in anything in [brackets] before you send it.": "发送前请核对内容，并填写所有 [方括号] 里的信息。",
  "Every step is already on your timeline.": "所有步骤都已在你的时间线上。",
  "Live AI is unavailable right now, so the offline rule engine answered. Same rules, same sources.": "实时 AI 暂时不可用，由离线规则引擎作答。规则和来源完全相同。",
  // Shell, navigation, palette
  "Stay in status": "保持合法身份",
  "Anchor · Stay in status": "Anchor · 保持合法身份",
  "Skip to content": "跳到正文",
  Primary: "主导航",
  "Your status": "你的身份",
  Agent: "智能体",
  Plan: "规划",
  About: "关于",
  Today: "今天",
  "My Documents": "我的证件",
  Docs: "证件",
  "Travel check": "出行检查",
  "Agent Inbox": "智能收件箱",
  Inbox: "收件箱",
  "Ask Anchor": "问 Anchor",
  Ask: "提问",
  Watcher: "政策监测",
  "What-if": "假设推演",
  Money: "财务",
  "How it's built": "实现原理",
  More: "更多",
  "More pages": "更多页面",
  "Close menu": "关闭菜单",
  "Can you leave and come back safely?": "能否安全出境再返美？",
  "Official updates, filtered for you": "为你筛选的官方更新",
  "Change a date and see every rule move": "改一个日期，看所有规则如何变化",
  "Scholarships, loan and tuition": "奖学金、贷款与学费",
  "The agent pipeline and build log": "智能体流程与构建日志",
  "Mei Lin": "Mei Lin",
  "F-1 · Data Science '27": "F-1 · 数据科学 2027 届",
  "Demo data · fictional student": "演示数据 · 虚构学生",
  "Every name, amount and date is invented": "所有姓名、金额和日期均为虚构",
  "Demo data": "演示数据",
  "Demo clock": "演示时钟",
  "Live clock": "实时时钟",
  "Toggle light and dark theme": "切换浅色/深色主题",
  "Search commands": "搜索命令",
  "Search commands…": "搜索命令…",
  "Search commands (Command K)": "搜索命令（Command K）",
  "Search commands (Control K)": "搜索命令（Control K）",
  "Command palette": "命令面板",
  Commands: "命令",
  "No commands found": "没有找到命令",
  Navigate: "导航",
  Actions: "操作",
  navigate: "选择",
  run: "运行",
  close: "关闭",
  "Ask Anchor a question": "向 Anchor 提问",
  "Export deadlines (.ics)": "导出截止日期（.ics）",
  "Toggle theme": "切换主题",
  "Print my plan": "打印我的计划",

  // Shared bits
  "Check with DSO": "请向 DSO 确认",
  "Verified source": "已核实来源",
  "Agent found": "智能体发现",
  Overdue: "已逾期",
  Critical: "紧急",
  High: "高",
  Medium: "中",
  Immigration: "移民",
  Tax: "税务",
  Scholarship: "奖学金",
  Academic: "学业",
  Employment: "就业",
  Other: "其他",
  "days late": "天已逾期",
  due: "到期",
  day: "天",
  days: "天",
  "No date": "无日期",
  today: "今天",
  tomorrow: "明天",
  yesterday: "昨天",
  Done: "完成",
  Jan: "1月", Feb: "2月", Mar: "3月", Apr: "4月", May: "5月", Jun: "6月",
  Jul: "7月", Aug: "8月", Sep: "9月", Oct: "10月", Nov: "11月", Dec: "12月",
  TBD: "待定",
  "View on Today": "在“今天”中查看",

  // Today
  "Good morning": "早上好",
  "Good afternoon": "下午好",
  "Good evening": "晚上好",
  "Nothing status-critical in the next two weeks.": "未来两周没有影响身份的紧急事项。",
  "Add from email": "从邮件添加",
  "Export .ics": "导出 .ics",
  "Status Shield": "身份护盾",
  "How safe your F-1 status is": "你的 F-1 身份有多安全",
  "of 100": "/ 100",
  Steady: "稳定",
  "Needs attention": "需要关注",
  "At risk": "有风险",
  "What is pulling your score down:": "拉低分数的原因：",
  "No open critical items in the next 60 days.": "未来 60 天没有未完成的紧急事项。",
  "Next 3 moves": "接下来 3 步",
  "Soonest critical and high items": "最近的紧急和高优先级事项",
  "All clear": "一切正常",
  "No critical or high items are open. Nice work.": "没有未完成的紧急或高优先级事项，做得好。",
  Deadlines: "截止事项",
  open: "项待办",
  "Due in 14 days": "14 天内到期",
  "Critical in 14 days": "14 天内紧急",
  "Money due in 30 days": "30 天内应付",
  Timeline: "时间线",
  "Filter by category": "按类别筛选",
  All: "全部",
  "Nothing in this category": "此类别下没有事项",
  "Try another filter, or paste a document in the Agent Inbox.": "换个筛选条件，或在智能收件箱中粘贴文件。",
  "Marked done. Shield updated.": "已标记完成，护盾已更新。",
  "Nothing open to export.": "没有可导出的待办事项。",

  // Agent Inbox
  "Checking engine": "正在检查引擎",
  "Qoder agent: live": "Qoder 智能体：在线",
  "Offline agent": "离线智能体",
  "Paste anything. Get a plan.": "粘贴任何内容，得到一份计划。",
  "The agent extracts every dated obligation, grounds it in official F-1 rules, and turns it into steps on your timeline.":
    "智能体会找出每一项有日期的义务，对照官方 F-1 规则，并变成你时间线上的具体步骤。",
  "Agent offline.": "智能体离线。",
  "The agent module is not available in this build yet, so runs are paused. Your timeline, What-if and Money screens still work.":
    "此版本暂未包含智能体模块，运行已暂停。时间线、假设推演和财务页面仍可正常使用。",
  "Sample inputs": "示例输入",
  "Email from the international office": "国际学生办公室的邮件",
  "Scholarship announcement": "奖学金公告",
  "Internship offer email": "实习录用邮件",
  "Tax season email": "报税季邮件",
  "Loan statement": "贷款账单",
  "Text for the agent": "交给智能体的文本",
  "Paste an email, scholarship page, offer letter...": "粘贴邮件、奖学金页面、录用信……",
  "to focus ·": "聚焦 ·",
  "to run": "运行",
  Clear: "清空",
  Running: "运行中",
  "Run agent": "运行智能体",
  "Pipeline trace": "流程追踪",
  Working: "处理中",
  Finished: "已完成",
  "Waiting for input": "等待输入",
  Extract: "提取",
  Classify: "分类",
  Ground: "对照规则",
  Reason: "推理",
  "Find every dated obligation": "找出每一项有日期的义务",
  "Sort into immigration, tax, money, school, work": "分为移民、税务、财务、学业、工作",
  "Match the official rule library": "匹配官方规则库",
  "Compute derived deadlines and risk": "计算派生期限和风险",
  "Write the next concrete steps": "写出下一步具体行动",
  "Show less": "收起",
  "Show more": "展开",
  Stopped: "已停止",
  Results: "结果",
  "Add all to timeline": "全部加入时间线",
  "All on your timeline": "已全部在时间线上",
  "The Qoder agent is reading your text. Live runs take about 20 seconds.": "Qoder 智能体正在阅读你的文本，在线运行约需 20 秒。",
  "Reading your text.": "正在阅读你的文本。",
  "Agent offline": "智能体离线",
  "No results yet": "暂无结果",
  "Results appear here once the agent is connected.": "智能体连接后，结果会显示在这里。",
  "Pick a sample above or paste your own text, then run the agent.": "选择上面的示例或粘贴你自己的文本，然后运行智能体。",
  Added: "已添加",
  "On timeline": "已在时间线上",
  "Add to timeline": "加入时间线",
  "Already on your timeline.": "已经在你的时间线上。",
  "The agent is offline right now.": "智能体目前离线。",
  "Paste some text or pick a sample first.": "请先粘贴文本或选择一个示例。",
  "No dated obligations found in that text.": "这段文本中没有找到有日期的义务。",
  "The agent hit an error. Try again.": "智能体出错了，请重试。",
  "Everything is already on your timeline.": "所有事项都已在你的时间线上。",

  // What-if
  "What-if simulator": "假设推演模拟器",
  "Change a date. See every rule move.": "改一个日期，看所有规则如何变化。",
  "The rule engine recomputes your OPT window, grace period, CPT deadline and address report as you edit.":
    "你一边修改，规则引擎就一边重新计算 OPT 窗口、宽限期、CPT 截止日期和地址报告期限。",
  "Reset to Mei's plan": "恢复 Mei 的计划",
  "Reset to Mei's plan.": "已恢复 Mei 的计划。",
  "Jump to what changed": "跳到变化部分",
  "Your plan": "你的计划",
  "Program end date": "项目结束日期",
  "Move date": "搬家日期",
  "Internship start": "实习开始日期",
  "Trip date": "出行日期",
  "CPT authorized": "CPT 已获批",
  "Yes, in SEVIS": "是，已录入 SEVIS",
  "Not yet": "尚未",
  "On-campus hours per week": "每周校内工作小时数",
  "On-campus work may not exceed 20 hours a week while school is in session. Ask your supervisor to cap shifts today.":
    "学期期间校内工作每周不得超过 20 小时。今天就请主管为你限制排班。",
  "Same as Mei's plan": "与 Mei 的计划相同",
  "No program end date": "无项目结束日期",
  "What changed": "变化",
  New: "新增",
  Removed: "已移除",
  Moved: "已变动",
  "Edit a date or the toggles to see deadlines move.": "修改日期或开关，看期限如何变化。",
  "All derived deadlines": "全部派生期限",
  "Add a program end date": "添加项目结束日期",
  "The OPT window is computed from it.": "OPT 窗口根据它来计算。",
  "OPT filing window": "OPT 申请窗口",
  "90 days before to 60 days after program end": "项目结束前 90 天至结束后 60 天",
  "Window opens": "窗口开启",
  "Window closes": "窗口关闭",
  "Program end": "项目结束",
  "Last day to file": "最后申请日",
  "Days until you can file": "距可申请还有",
  Status: "状态",
  "Window is open": "窗口已开启",
  "Window closed": "窗口已关闭",

  // Money
  "Every dollar with a deadline": "每一笔有截止日期的钱",
  "F-1 students can't use FAFSA, so scholarships, loans and tuition timing carry more weight.":
    "F-1 学生不能申请 FAFSA，所以奖学金、贷款和学费的时间安排更加重要。",
  "At stake in the next 30 days": "未来 30 天涉及金额",
  "Nothing due in 30 days.": "30 天内没有到期款项。",
  "Scholarships in progress": "进行中的奖学金",
  Scholarships: "奖学金",
  "No scholarships yet": "暂无奖学金",
  "Paste a scholarship page in the Agent Inbox to add one.": "在智能收件箱中粘贴奖学金页面即可添加。",
  "Private loan": "私人贷款",
  Autopay: "自动扣款",
  Cosigned: "共同签署人",
  Yes: "是",
  "No loan on file": "没有贷款记录",
  Tuition: "学费",
  "Wire by": "电汇截止",
  "No tuition on file": "没有学费记录",
  "Draft 2 of 3": "第 2 稿（共 3 稿）",
  "Not started": "未开始",
  "Autopay off": "自动扣款未开启",
  Scheduled: "已安排",
  "13 units planned": "已计划 13 学分",

  // Watcher
  "Anchor scans the Federal Register for F-1 and OPT changes and scores each one against your profile.":
    "Anchor 扫描联邦公报（Federal Register）中与 F-1 和 OPT 相关的变化，并根据你的情况为每条打分。",
  Scanning: "扫描中",
  "Scan now": "立即扫描",
  "Morning brief": "早间简报",
  "Top 3 things this week": "本周最重要的 3 件事",
  "Nothing urgent this week. Enjoy it.": "本周没有紧急事项，好好享受吧。",
  Update: "更新",
  "Why this matters to you:": "与你的关系：",
  Source: "来源",
  Relevance: "相关度",
  "No updates": "暂无更新",
  "Scan again later.": "稍后再扫描。",
  "Scan complete. No new updates.": "扫描完成，没有新的更新。",
  "Scan failed. Showing saved updates.": "扫描失败，显示已保存的更新。",
  "Appeal watch": "关注上诉",
  "Fee change": "费用变化",
  "Duration-of-status rule vacated by federal court (appeal watch)": "联邦法院撤销固定入境期限规则，D/S 继续有效（关注上诉）",
  "DHS's 2026 final rule would have cut the grace period to 30 days and replaced duration of status with fixed admission periods. A federal court vacated it on Nov 16, 2026 (reported by NAFSA). Unless the ruling is stayed or reversed, today's 60-day rules stay in effect.":
    "DHS 2026 年的最终规则原本会把宽限期缩短为 30 天，并以固定入境期限取代身份有效期（D/S）。联邦法院已于 2026 年 11 月 16 日撤销该规则（据 NAFSA 报道）。除非裁决被暂缓执行或推翻，现行的 60 天规则继续有效。",
  "Your grace period and OPT start window depend on which rule is in force.": "你的宽限期和 OPT 开始窗口取决于哪条规则生效。",
  "Federal Register: Optional Practical Training Fees": "联邦公报：OPT（选择性实习培训）申请费用",
  "A new Federal Register document about OPT fees was published. Check the fee amount before you file your I-765.":
    "联邦公报发布了一份关于 OPT 费用的新文件。递交 I-765 前请核对费用金额。",
  "You plan to file for OPT in spring 2027; the filing fee may change.": "你计划在 2027 年春季申请 OPT，申请费可能会变。",
  "Federal Register / NAFSA": "联邦公报 / NAFSA",
  "Federal Register / NAFSA (appeal watch)": "联邦公报 / NAFSA（关注上诉）",
  "Federal Register": "联邦公报",

  // How it's built
  Input: "输入",
  "Email, scholarship page, offer letter": "邮件、奖学金页面、录用信",
  "Dated obligations, amounts, who": "有日期的义务、金额、相关方",
  "Immigration, tax, money, school, work": "移民、税务、财务、学业、工作",
  "Match official rules + primary source": "匹配官方规则 + 原始来源",
  "Rule engine derives deadlines, risk": "规则引擎推算期限和风险",
  "2-4 concrete next steps": "2 到 4 个具体的下一步",
  "Shield, countdowns, .ics": "护盾、倒计时、.ics",
  "Input → agent → a plan you can trust": "输入 → 智能体 → 一份可信的计划",
  "Every deadline is grounded in a cited rule. The model reads; a deterministic rule engine does the date math, so the dates are never hallucinated.":
    "每个期限都有引用的规则作依据。模型负责阅读，确定性的规则引擎负责日期计算，所以日期绝不会是模型编造的。",
  "Agent pipeline": "智能体流程",
  "Same schema live or offline": "在线与离线使用相同的数据结构",
  "Qoder agent (live)": "Qoder 智能体（在线）",
  "With the local server running, Extract, Classify and Plan call the Qoder CLI in headless mode and return strict JSON.":
    "本地服务器运行时，提取、分类和规划三步会以无界面模式调用 Qoder CLI，并返回严格的 JSON。",
  "On the public static link, a deterministic in-browser extractor produces the same schema, so the demo never breaks.":
    "在公开的静态链接上，由浏览器内的确定性提取器生成相同的数据结构，所以演示永远不会中断。",
  "Rule library": "规则库",
  "Built with Qoder": "使用 Qoder 构建",
  "Prompt log from the build": "构建过程中的提示词记录",
  "Loading build log": "正在加载构建日志",
  "Build log not exported yet": "构建日志尚未导出",
  Prompt: "提示词",

  // My Documents
  "Immigration documents": "移民证件",
  "Every date on your passport, visa, I-20, I-94 and OPT card, turned into a countdown and a plain-English answer.":
    "把护照、签证、I-20、I-94 和 OPT 卡上的每个日期变成倒计时和通俗易懂的说明。",
  "Your documents": "你的证件",
  "Travel readiness": "出行准备",
  "documents ready for travel": "份证件可用于出行",
  "document ready for travel": "份证件可用于出行",
  "No trip on file, so this assumes you are staying in the U.S.": "没有出行记录，因此按你留在美国计算。",
  "Next expiry": "下一个到期",
  "Nothing coming up": "近期没有到期",
  "Trip on file": "已登记行程",
  "Trip abroad": "出国行程",
  "None yet": "暂无",
  "Add one to test every document against your return date.": "添加行程，用返美日期检查每份证件。",
  "Plan a trip": "规划行程",
  Passport: "护照",
  Visa: "签证",
  "Visa stamp": "签证",
  "I-94 record": "I-94 记录",
  "OPT card": "OPT 卡",
  "F-1 visa stamp": "F-1 签证",
  "Form I-20": "I-20 表",
  "EAD (OPT card)": "EAD（OPT 卡）",
  "Edit passport": "编辑护照",
  "Edit visa stamp": "编辑签证",
  "Edit I-20": "编辑 I-20",
  "Edit I-94 record": "编辑 I-94 记录",
  "Edit OPT card": "编辑 OPT 卡",
  "Add OPT card": "添加 OPT 卡",
  Edit: "编辑",
  Ready: "就绪",
  "Action needed": "需要处理",
  "Not needed yet": "暂不需要",
  "Country not set": "未设置国家/地区",
  "SEVIS record": "SEVIS 记录",
  "Arrival record": "入境记录",
  "Optional Practical Training": "OPT（选择性实习培训）",
  "UC Berkeley": "UC Berkeley",
  "Not added": "未添加",
  Issued: "签发日期",
  Expires: "到期日期",
  Entries: "入境次数",
  Multiple: "多次",
  "Travel signature": "旅行签名",
  "Signature valid until": "签名有效至",
  "Program ends": "项目结束",
  "OPT filing window opens": "OPT 申请窗口开启",
  "Most recent entry": "最近一次入境",
  "Admit until": "准许停留至",
  "D/S": "D/S",
  Starts: "开始",
  Ends: "结束",
  "Unemployment used": "已用失业天数",
  "expires in": "距到期还有",
  expired: "已过期",
  expires: "到期：",
  ago: "",
  "filing opens in": "距开放申请还有",
  "filing opened": "申请已开放",
  "filing opens": "开放申请：",
  "admitted for": "获准停留期限",
  "Duration of status · no fixed end date": "身份有效期 · 无固定结束日期",
  "No date yet": "暂无日期",
  "Add your dates to start the countdown": "添加日期以开始倒计时",
  "No fixed end date": "无固定结束日期",
  Rule: "规则",
  "The rules behind this": "背后的规则",
  "The rule behind this": "背后的规则",
  "See it in the Watcher": "在政策监测中查看",
  "Saved only in this browser": "仅保存在此浏览器中",
  Save: "保存",
  Cancel: "取消",
  "Remove card": "移除卡片",
  "Stored only in this browser": "仅存储在此浏览器中",
  "Anchor keeps these dates in this browser's local storage. It only ever asks for the last 4 characters of a document number, never the whole thing.":
    "Anchor 把这些日期保存在本浏览器的本地存储中。证件号码只需填写最后 4 位，绝不会要求完整号码。",
  "Showing demo data for a fictional student.": "正在显示一位虚构学生的演示数据。",
  "Showing your saved edits.": "正在显示你保存的修改。",
  "Reset to demo data": "恢复演示数据",
  "OPT card removed.": "OPT 卡已移除。",
  "Demo data restored.": "演示数据已恢复。",
  Country: "国家/地区",
  "Passport number": "护照号码",
  "Issued at": "签发地",
  "Embassy or consulate, e.g. AIT Taipei": "使领馆，例如 AIT Taipei",
  "SEVIS ID": "SEVIS ID",
  "Page 2, signed by your DSO.": "第 2 页，由你的 DSO 签名。",
  "Program start": "项目开始",
  "Admitted for duration of status (D/S)": "按身份有效期（D/S）准许停留",
  "Only if your I-94 shows a date.": "仅当你的 I-94 上显示具体日期时填写。",
  Category: "类别",
  Start: "开始",
  End: "结束",
  "Unemployment days used": "已用失业天数",
  "Out of 90 days (150 on STEM OPT).": "上限 90 天（STEM OPT 为 150 天）。",
  "Last 4 characters only. Never the full number.": "只填最后 4 位，不要填完整号码。",
  "last 4 only": "仅最后 4 位",
  optional: "选填",
  "Last 4 only, e.g. 4821": "仅最后 4 位，例如 4821",
  "Choose…": "请选择…",
  "Post-completion OPT (c)(3)(B)": "毕业后 OPT (c)(3)(B)",
  "STEM OPT extension (c)(3)(C)": "STEM OPT 延期 (c)(3)(C)",
  "Expiry must be after the issue date.": "到期日期必须晚于签发日期。",
  "Program end must be after the start date.": "项目结束日期必须晚于开始日期。",
  "End date must be after the start date.": "结束日期必须晚于开始日期。",
  "Use a real date in YYYY-MM-DD form.": "请按 YYYY-MM-DD 格式填写有效日期。",
  "For your privacy, type only the last 4 characters.": "为保护隐私，只输入最后 4 位。",
  "Enter the issue date.": "请输入签发日期。",
  "Enter the expiry date.": "请输入到期日期。",
  "Enter the signature date.": "请输入签名日期。",
  "Enter the program start date.": "请输入项目开始日期。",
  "Enter the program end date.": "请输入项目结束日期。",
  "Enter the admit-until date.": "请输入准许停留截止日期。",
  "Enter the entry date.": "请输入入境日期。",
  "Enter the start date.": "请输入开始日期。",
  "Enter the end date.": "请输入结束日期。",
  "Choose a country.": "请选择国家/地区。",
  "Choose a category.": "请选择类别。",
  "Passport saved. Countdowns updated.": "护照已保存，倒计时已更新。",
  "Visa stamp saved. Countdowns updated.": "签证已保存，倒计时已更新。",
  "I-20 saved. Countdowns updated.": "I-20 已保存，倒计时已更新。",
  "I-94 record saved. Countdowns updated.": "I-94 记录已保存，倒计时已更新。",
  "OPT card saved. Countdowns updated.": "OPT 卡已保存，倒计时已更新。",

  // Document meanings (engine headlines)
  "Add your dates": "添加日期",
  "Expired: renew before any travel": "已过期：出行前务必续办",
  "Expires before you return": "在你返美前到期",
  "Valid for re-entry": "可用于重新入境",
  "Valid for travel": "可用于出行",
  "Under six months of validity": "有效期不足六个月",
  "Covered by automatic revalidation": "适用签证自动重新生效",
  "New visa needed to come back": "返美需要新签证",
  "OK to stay, not to re-enter": "可以留美，不能重新入境",
  "Expired, and that's OK while you stay in the U.S. You need a new visa to come back from a trip home.":
    "已过期，但人在美国期间没有关系。回国后要返美，需要办新签证。",
  "No travel signature on file": "没有旅行签名记录",
  "Travel signature expired": "旅行签名已过期",
  "New signature needed before your trip": "出行前需要新的签名",
  "Trip is longer than five months": "行程超过五个月",
  "F-1 students can generally re-enter after five months or less abroad; a longer absence can mean you need a new I-20. Talk to your DSO before you book.":
    "F-1 学生离境五个月或以内一般可以重新入境；离境更久可能需要新的 I-20。订票前请先咨询 DSO。",
  "Travel signature expires soon": "旅行签名即将到期",
  "Travel signature valid": "旅行签名有效",
  "Duration of status": "身份有效期（D/S）",
  "Admitted until": "准许停留至",
  "Duration-of-status rule (appeal watch)": "身份有效期规则（关注上诉）",
  "I-94 admit-until date": "I-94 准许停留截止日期",
  "Admission period ended": "准许停留期已结束",
  "Admission period ends soon": "准许停留期即将结束",
  "Admitted until a fixed date": "准许停留至固定日期",
  "No OPT card yet": "还没有 OPT 卡",
  "No OPT card yet. Add your program end date to your I-20 to see when your OPT filing window opens.":
    "还没有 OPT 卡。在 I-20 中添加项目结束日期，即可看到 OPT 申请窗口何时开启。",
  "OPT card expired": "OPT 卡已过期",
  "Unemployment limit reached": "已达失业天数上限",
  "OPT card ends soon": "OPT 卡即将到期",
  "OPT approved": "OPT 已获批",
  "Work authorized": "已获工作许可",
  "CBP I-94 website": "CBP I-94 网站",

  // Travel check
  "Can I leave and come back?": "我能出境再返美吗？",
  "Enter a trip. Anchor checks your documents against the official re-entry rules, then tells you what to fix and by when.":
    "输入一次行程。Anchor 会按官方重新入境规则检查你的证件，告诉你需要处理什么、最晚什么时候处理。",
  Destination: "目的地",
  Depart: "出发",
  Return: "返回",
  "Try it:": "试试看：",
  "change the passport country in My Documents": "在“我的证件”中更改护照国家/地区",
  ". The six-month rule flips for countries that are not on the exemption list.": "。不在豁免名单上的国家，六个月规则的结果会随之改变。",
  "Waiting for dates": "等待日期",
  "Add your departure and return dates to run the check": "添加出发和返回日期以开始检查",
  "Your return date is before your departure date": "返回日期早于出发日期",
  "No-go": "暂不宜出行",
  Caution: "注意",
  Go: "可以出行",
  Pass: "通过",
  Check: "核对",
  Fix: "处理",
  "Ready to travel": "可以出行",
  "Draft email to DSO": "起草给 DSO 的邮件",
  "Re-entry checklist": "重新入境清单",
  "Fix plan": "处理计划",
  "Before you fly": "出发之前",
  "Add fix plan to timeline": "将处理计划加入时间线",
  "View on your timeline": "在时间线上查看",
  Trip: "行程",
  "Email to your DSO": "给 DSO 的邮件",
  "Anchor drafts it and never sends it. Edit anything, then copy it into your own mail app.":
    "Anchor 只负责起草，绝不会替你发送。你可以随意修改，然后复制到自己的邮箱里。",
  Close: "关闭",
  Subject: "主题",
  Message: "正文",
  Copy: "复制",
  Copied: "已复制",
  "Copied. Paste it into your mail app.": "已复制，请粘贴到你的邮箱中。",
  "Email copied. Anchor did not send anything.": "邮件已复制，Anchor 没有发送任何内容。",
  "Copy is blocked here. The message is selected: press Ctrl or Cmd + C.": "此处无法复制。正文已选中，请按 Ctrl 或 Cmd + C。",
  "Passport validity": "护照有效期",
  "Trip length": "行程长度",
  "Return before program end": "在项目结束前返回",
  "Visa expired": "签证已过期",
  "Visa expires": "签证到期",
  "I-20 signature expired": "I-20 签名已过期",
  "I-20 signature expires": "I-20 签名到期",
  "Passport expires": "护照到期",
  "Request a new travel signature": "申请新的旅行签名",
  "Request a travel signature": "申请旅行签名",
  "Request a new I-20 travel signature": "申请新的 I-20 旅行签名",
  "Renew your passport": "续办护照",
  "Get the I-20 travel signature so revalidation applies": "取得 I-20 旅行签名，以适用签证自动重新生效",
  "Confirm your OPT plan with your DSO before you leave": "出发前与 DSO 确认你的 OPT 安排",
  "Talk to your DSO about being abroad more than 5 months": "离境超过 5 个月，请先咨询 DSO",
  "Pack your re-entry documents": "备好重新入境文件",
  "Valid F-1 visa": "有效的 F-1 签证",
  "I-20 with a valid DSO travel signature": "带有效 DSO 旅行签名的 I-20",
  "Proof of enrollment and funding (recommended)": "在读证明和资金证明（建议携带）",
  "Expired F-1 visa plus a printout of your I-94 record (automatic revalidation)": "过期的 F-1 签证加 I-94 记录打印件（签证自动重新生效）",
  "No travel signature date on file. Add it in My Documents, or ask your DSO to sign your I-20 for travel.":
    "没有旅行签名日期记录。请在“我的证件”中添加，或请 DSO 在你的 I-20 上签旅行签名。",
  "There is no travel signature date on file for your I-20.": "你的 I-20 没有旅行签名日期记录。",
  "Send the request to your DSO (use the drafted email) or file it in the international office portal":
    "把申请发给 DSO（可用起草好的邮件），或在国际学生办公室门户网站提交",
  "Collect or download the signed I-20 before your flight": "起飞前领取或下载已签名的 I-20",
  "Carry the signed I-20 in your carry-on, not in checked luggage": "已签名的 I-20 放在随身行李中，不要托运",
  "No passport expiry date on file. Add it in My Documents to check this.": "没有护照到期日期记录。请在“我的证件”中添加以便检查。",
  "If your valid visa is in the old passport, keep it and carry both passports": "如果有效签证在旧护照上，请保留旧护照并同时携带两本护照",
  "Update the passport details in My Documents": "在“我的证件”中更新护照信息",
  "No visa expiry date on file. Add it in My Documents to check this.": "没有签证到期日期记录。请在“我的证件”中添加以便检查。",
  "Complete Form DS-160 and pay the visa application fee": "填写 DS-160 表并缴纳签证申请费",
  "Bring your passport, signed I-20, SEVIS fee receipt and proof of funding": "携带护照、已签名的 I-20、SEVIS 费收据和资金证明",
  "Leave buffer days: the consulate keeps your passport until the visa is issued": "留出缓冲时间：签证签发前，领事馆会扣留你的护照",
  "If not, ask your DSO what a longer absence means for your SEVIS record before you leave": "如果不能，出发前问清 DSO 长时间离境对你的 SEVIS 记录有什么影响",
  "No program end date on file. Add it to your I-20 in My Documents to check this.": "没有项目结束日期记录。请在“我的证件”的 I-20 中添加以便检查。",
  "Ask your DSO whether to travel before your OPT is approved": "问 DSO 是否应在 OPT 获批前出行",
  "If you already have an EAD, carry it with proof of employment or a job search": "如果已有 EAD，请随身携带，并附上在职证明或求职证明",
  "Admitted until D/S (duration of status), so it is unexpired. Automatic revalidation needs it: carry a printout.":
    "准许停留至 D/S（身份有效期），因此未过期。签证自动重新生效需要用到它，请携带打印件。",
  "Admitted until D/S (duration of status): no fixed end date while you keep F-1 status. You get a new I-94 record when you re-enter.":
    "准许停留至 D/S（身份有效期）：只要保持 F-1 身份，就没有固定结束日期。重新入境时会生成新的 I-94 记录。",
  "No admit-until value on file. F-1 students are normally admitted for D/S: check your latest I-94 and add it in My Documents.":
    "没有准许停留截止记录。F-1 学生通常按 D/S 准许停留：请查看最新的 I-94 并在“我的证件”中添加。",

  // Ask Anchor
  "Ask in plain words.": "用大白话提问。",
  "Short answers grounded only in Anchor's official rule library and your own deadlines. Every answer shows its source.":
    "简短回答，只依据 Anchor 的官方规则库和你自己的期限。每个回答都会标明来源。",
  "Ask Anchor chat": "问 Anchor 对话",
  "Conversation with Anchor": "与 Anchor 的对话",
  "Your question for Anchor": "你想问 Anchor 的问题",
  "Ask about work, travel, OPT, taxes…": "可以问工作、出行、OPT、报税……",
  "Send question": "发送问题",
  "Answers come only from the cited official rules. Not legal advice.": "回答只来自所引用的官方规则，不构成法律建议。",
  "to send ·": "发送 ·",
  "for a new line": "换行",
  "Qoder · live": "Qoder · 在线",
  live: "在线",
  "Offline engine": "离线引擎",
  "Answers come from the built-in retrieval engine": "回答来自内置的检索引擎",
  "What do you want to know?": "你想了解什么？",
  "Suggested questions": "推荐问题",
  "Can I fly home to Taiwan for winter break?": "寒假可以飞回台湾吗？",
  "How many hours can I work on campus?": "我在校内每周最多能工作几小时？",
  "When can I apply for OPT?": "我什么时候可以申请 OPT？",
  "My visa stamp expired. Am I out of status?": "我的签证过期了，身份会失效吗？",
  "Do I have to file taxes with no income?": "没有收入也要报税吗？",
  "Official sources": "官方来源",
  "Official wording": "官方原文",
  "Your related deadlines": "你的相关期限",
  "Check with your DSO": "请向 DSO 确认",
  "Thinking with Qoder…": "Qoder 正在思考…",
  "Searching the rule library…": "正在检索规则库…",
  "Anchor answered: ": "Anchor 的回答：",
  "Anchor answered:": "Anchor 的回答：",
  "You asked:": "你的提问：",
  "Anchor answered. Open Ask Anchor to read it.": "Anchor 已回答，打开“问 Anchor”查看。",

  // Seeded timeline items and their sources
  "Golden Bear International Scholarship essay": "Golden Bear 国际学生奖学金文书",
  "Largest award you're eligible for as an F-1 student; no FAFSA required.": "这是你作为 F-1 学生可申请的最高额奖项，无需 FAFSA。",
  "Finish essay draft 3 tonight": "今晚完成文书第 3 稿",
  "Ask Prof. Alvarez for the recommendation (sent Monday)": "请 Alvarez 教授写推荐信（周一已发请求）",
  "Upload transcript PDF": "上传成绩单 PDF",
  "Scholarship portal (demo)": "奖学金门户（演示）",
  "Asia Pacific Leaders Fund application": "亚太领袖基金申请",
  "Open to international undergraduates in STEM-adjacent majors.": "面向 STEM 相关专业的国际本科生。",
  "Draft 500-word statement": "起草 500 字陈述",
  "Collect proof of enrollment": "准备在读证明",
  "Fund website (demo)": "基金网站（演示）",
  "Women in Data Science travel grant": "Women in Data Science 差旅资助",
  "Covers conference travel; pairs with your research assistant role.": "资助参加会议的差旅费，和你的研究助理工作相契合。",
  "Pick conference": "选定会议",
  "Get advisor sign-off": "取得导师签字同意",
  "Grant page (demo)": "资助页面（演示）",
  "Private student loan payment (cosigned)": "私人学生贷款还款（有共同签署人）",
  "A late payment hits your cosigner's credit and adds a $25 fee.": "逾期还款会影响共同签署人的信用，并产生 $25 滞纳金。",
  "Turn on autopay in the lender portal": "在贷款方门户开启自动扣款",
  "Lender notice (demo)": "贷款方通知（演示）",
  "Spring tuition installment": "春季学期学费分期",
  "Unpaid tuition can block enrollment, and enrollment is what keeps your F-1 status.": "学费未缴可能导致无法注册，而保持注册正是维持 F-1 身份的关键。",
  "Check CalCentral balance": "查看 CalCentral 余额",
  "Schedule the international wire 5 business days early": "提前 5 个工作日安排国际电汇",
  "Billing statement (demo)": "账单（演示）",
  "Spring Phase 2 enrollment: keep 12+ units": "春季第 2 阶段选课：保持 12 学分以上",
  "Dropping below 12 units without DSO approval breaks F-1 status.": "未经 DSO 批准降到 12 学分以下会破坏 F-1 身份。",
  "Enroll in your backup course before dropping anything": "退任何课之前，先选上备选课程",
  "Screenshot your schedule": "截图保存课表",

  // Derived deadlines (rule engine)
  "Last day to file for OPT": "OPT 最后申请日",
  "USCIS must receive your I-765 within 60 days after your program end date, or you lose OPT.":
    "USCIS 必须在项目结束日期后 60 天内收到你的 I-765，否则你将失去 OPT 资格。",
  "Ask your DSO for the OPT recommendation 2-3 weeks before": "提前 2 到 3 周请 DSO 出具 OPT 推荐",
  "Prepare photos, I-94 and EAD fee": "准备照片、I-94 和 EAD 申请费",
  "File early: aim for the first 30 days of the window": "尽早递交：争取在窗口开启后 30 天内",
  "Keep the USCIS receipt notice": "保存 USCIS 收据通知",
  "Grace period ends (if no OPT filed)": "宽限期结束（如未申请 OPT）",
  "Without OPT or a transfer, you must leave or change status by this day.": "如果没有 OPT 也没有转学，你必须在这天之前离境或变更身份。",
  "Decide: OPT, grad school transfer, or departure": "做决定：OPT、转读研究生，还是离境",
  "Confirm the date with your DSO": "与 DSO 确认日期",
  "Report your new address to your DSO": "向 DSO 报告新地址",
  "Update your address in the international office portal": "在国际学生办公室门户更新地址",
  "Save the confirmation email": "保存确认邮件",
  "I-20 travel signature expires": "I-20 旅行签名到期",
  "Get a new I-20 travel signature before your trip": "出行前取得新的 I-20 旅行签名",
  "Request a new signature 2 weeks before any trip": "任何出行前 2 周申请新签名",
  "Get CPT authorized before your internship": "实习开始前取得 CPT 批准",
  "Send the offer letter to your DSO": "把录用信发给 DSO",
  "Enroll in the required internship course": "选修规定的实习课程",
  "Do not start until the CPT I-20 is issued": "拿到 CPT I-20 之前不要开始工作",
  "Report employment in the SEVP portal within 10 days of starting": "入职后 10 天内在 SEVP 门户报告工作信息",
  "More than 20 hours a week while school is in session violates F-1 status.": "学期期间每周工作超过 20 小时会违反 F-1 身份规定。",
  "Ask your supervisor to cap shifts at 20 hours today": "今天就请主管把排班控制在 20 小时以内",
  "You had U.S. wages, so file 1040-NR with Form 8843 attached by April 15.": "你有美国工资收入，所以须在 4 月 15 日前递交附有 Form 8843 的 1040-NR。",
  "Every F-1 student files Form 8843, even with no income.": "每位 F-1 学生都要递交 Form 8843，没有收入也一样。",
  "Wait for your W-2 / 1042-S (late January)": "等待 W-2 / 1042-S（1 月下旬）",
  "Use the school's free nonresident tax software": "使用学校提供的免费非居民报税软件",

  // Items the document checks add
  "Renew passport": "续办护照",
  "Renew before you book any international trip": "预订任何国际行程前先续办",
  "Update the new dates in My Documents": "在“我的证件”中更新新日期",
  "Check renewal processing times with your country's consulate": "向你所在国家的领事馆查询续办所需时间",
  "Book a visa appointment before your trip": "出行前预约签证面谈",
  "Book an F-1 visa appointment at the U.S. embassy or consulate where you will be": "在你所在地的美国使领馆预约 F-1 签证面谈",
  "Bring your passport, your I-20 with a current travel signature, transcripts and proof of funding": "携带护照、带有效旅行签名的 I-20、成绩单和资金证明",
  "Keep your return flight flexible until the visa is back in your passport": "签证贴回护照之前，返程机票保持可改签",
  "OPT work authorization (EAD) ends": "OPT 工作许可（EAD）到期",
  "If your degree qualifies, ask your DSO about the STEM OPT extension: you can file up to 90 days before this date":
    "如果你的学位符合条件，可向 DSO 咨询 STEM OPT 延期：最早可在此日期前 90 天递交",
  "Otherwise decide with your DSO: new program, change of status or departure": "否则请与 DSO 商定：读新项目、变更身份或离境",
  "OPT unemployment limit reached": "已达 OPT 失业天数上限",
  "Report any new job in the SEVP Portal within 10 days of starting": "任何新工作在入职后 10 天内在 SEVP Portal 报告",
  "Tell your DSO if you are getting close to the limit": "快到上限时告诉你的 DSO",
};

/* ---------- strings with dates, numbers or countries ---------- */
const TEMPLATES = {
  "Added {n} step to your timeline ({n} already there).": "已将 {n1} 个步骤加入你的时间线（{n2} 个已在其中）。",
  "Added {n} steps to your timeline ({n} already there).": "已将 {n1} 个步骤加入你的时间线（{n2} 个已在其中）。",
  "Next expiry: Passport, {d}": "下一个到期：护照，{d}",
  "Next expiry: Visa, {d}": "下一个到期：签证，{d}",
  "Next expiry: I-20, {d}": "下一个到期：I-20，{d}",
  "Next expiry: I-94, {d}": "下一个到期：I-94，{d}",
  "Next expiry: EAD, {d}": "下一个到期：EAD，{d}",
  // Relative time and spans
  "in {n} days": "{n} 天后",
  "{n} days ago": "{n} 天前",
  "{n} day ago": "{n} 天前",
  "{n} days": "{n} 天",
  "{n} day": "{n} 天",
  "{n} yr": "{n} 年",
  "{n} yr {n} mo": "{n} 年 {n} 个月",
  "{n} mo": "{n} 个月",
  "{n} mo {n} days": "{n} 个月 {n} 天",
  "{n} mo {n} day": "{n} 个月 {n} 天",
  "{n} h": "{n} 小时",
  "{n} s": "{n} 秒",
  "{n} of {n}": "{n} / {n}",
  "{n} open": "{n} 项待办",
  "{n} urgent": "{n} 项紧急",
  "{n} step": "{n} 个步骤",
  "{n} steps": "{n} 个步骤",
  "{d} to {d}": "{d} 至 {d}",
  "{d} – {d}": "{d} – {d}",

  // Today
  "{n} status-critical deadline need you soon. Everything else is on track.": "{n} 个影响身份的截止事项需要你尽快处理，其他一切正常。",
  "{n} status-critical deadlines need you soon. Everything else is on track.": "{n} 个影响身份的截止事项需要你尽快处理，其他一切正常。",
  "Status Shield score {n} out of {n}": "身份护盾得分 {n} / {n}",
  "Exported {n} open deadlines to your calendar file.": "已将 {n} 个未完成截止事项导出到日历文件。",

  // Inbox
  "Found {n} deadline.": "找到 {n} 个截止事项。",
  "Found {n} deadlines.": "找到 {n} 个截止事项。",
  "Added {n} item to your timeline.": "已将 {n} 项加入你的时间线。",
  "Added {n} items to your timeline.": "已将 {n} 项加入你的时间线。",

  // What-if
  "{n} vs. Mei's plan": "与 Mei 的计划相比有 {n} 处变化",
  "{n} deadline changed": "{n} 个期限有变化",
  "{n} deadlines changed": "{n} 个期限有变化",
  "{n} deadline moved": "{n} 个期限已变动",
  "{n} deadlines moved": "{n} 个期限已变动",
  "{n} h is over the {n} h limit": "{n} 小时超过了 {n} 小时上限",
  "OPT window {d} – {d}": "OPT 窗口 {d} – {d}",
  "OPT window from {d} to {d}": "OPT 窗口：{d} 至 {d}",
  "{n} hours breaks the 20-hour limit.": "{n} 小时超过了每周 20 小时的上限。",
  "On-campus hours too high ({n}/week)": "校内工作时间过长（每周 {n} 小时）",
  "OPT unemployment clock: {n} days left": "OPT 失业计时：剩余 {n} 天",

  // Money
  "{n} open application": "{n} 份申请进行中",
  "{n} open applications": "{n} 份申请进行中",

  // About
  "{n} F-1 rules with source links, each marked verified or check with your DSO.": "{n} 条 F-1 规则，均附来源链接，并标明“已核实”或“请向 DSO 确认”。",

  // Derived deadlines
  "Form 8843 + 1040-NR (tax year {n})": "Form 8843 + 1040-NR（{n} 纳税年度）",
  "Earliest day USCIS accepts your I-765: {n} days before your {d} program end date.": "USCIS 最早受理你 I-765 的日期：项目结束日期 {d} 之前 {n} 天。",
  "You moved on {d}; SEVIS must be updated within {n} days.": "你在 {d} 搬家；SEVIS 必须在 {n} 天内更新。",
  "Your DSO signed your I-20 on {d}; it is valid {n} months for re-entry.": "DSO 于 {d} 在你的 I-20 上签名，重新入境有效期为 {n} 个月。",
  "Your DSO signed your I-20 on {d}; it is valid {n} months for re-entry. You return around {d}, after it expires, so get a new signature before your {d} flight.":
    "DSO 于 {d1} 在你的 I-20 上签名，重新入境有效期为 {n1} 个月。你大约在 {d2} 返美，那时签名已过期，所以请在 {d3} 的航班前取得新签名。",
  "Your internship starts {d}. Working even one day before CPT is in SEVIS is a status violation.": "你的实习从 {d} 开始。CPT 录入 SEVIS 之前，哪怕工作一天也属于违反身份规定。",
  "Confirm {n} is in checking by {d}": "{d} 前确认支票账户里有 {n}",

  // My Documents
  "{n}% of the validity period left": "有效期剩余 {n}%",
  "Checked against your trip to {c}, back {d}.": "已按你前往{c}、{d} 返回的行程检查。",
  "Checked against your trip, back {d}.": "已按你 {d} 返回的行程检查。",
  "Checked against your trip to {c}, back {d}. EAD not needed yet.": "已按你前往{c}、{d} 返回的行程检查。EAD 暂不需要。",
  "Checked against your trip, back {d}. EAD not needed yet.": "已按你 {d} 返回的行程检查。EAD 暂不需要。",
  "No trip on file, so this assumes you are staying in the U.S. EAD not needed yet.": "没有出行记录，因此按你留在美国计算。EAD 暂不需要。",
  "{n} days abroad": "在海外 {n} 天",
  "{n} day abroad": "在海外 {n} 天",
  "Fix {n} field to save.": "请修正 {n} 个字段后保存。",
  "Fix {n} fields to save.": "请修正 {n} 个字段后保存。",
  "Enter a whole number from {n} to {n}.": "请输入 {n} 到 {n} 之间的整数。",
  "Keep this under {n} characters.": "请控制在 {n} 个字符以内。",
  "OPT filing window · {d}": "OPT 申请窗口 · {d}",
  "{c} is on ICE's six-month exemption list: the passport only has to be valid on the day you re-enter.":
    "{c}在 ICE 的六个月豁免名单上：护照只需在重新入境当天有效。",
  "{c} is not on ICE's exemption list: the passport must be valid six months past re-entry.":
    "{c}不在 ICE 的豁免名单上：护照有效期须比重新入境日多出六个月。",
  "Add your passport's expiry date so Anchor can count down to it.": "添加护照到期日期，Anchor 就能开始倒计时。",
  "Add your visa's expiry date so Anchor can count down to it.": "添加签证到期日期，Anchor 就能开始倒计时。",
  "Add your I-94 admit-until date, or mark it D/S, so Anchor can count down to it.": "添加 I-94 准许停留截止日期或标记为 D/S，Anchor 就能开始倒计时。",
  "Add your OPT card's end date so Anchor can count down to it.": "添加 OPT 卡结束日期，Anchor 就能开始倒计时。",
  "Your passport expired on {d}. You need a valid passport to re-enter the U.S., so renew it before you book any international trip.":
    "你的护照已于 {d} 过期。重新入境美国需要有效护照，请在预订任何国际行程前续办。",
  "Your passport expires {d}, before you come back from {c} on {d}. Renew it before you fly.":
    "你的护照 {d1} 到期，早于你 {d2} 从{c1}返美的日期。请在出发前续办。",
  "Your passport expires {d}, before you come back from your trip on {d}. Renew it before you fly.":
    "你的护照 {d1} 到期，早于你 {d2} 返美的日期。请在出发前续办。",
  "{c} is on ICE's six-month exemption list, so your passport only needs to be valid through the day you re-enter the U.S. Yours is good until {d}.":
    "{c}在 ICE 的六个月豁免名单上，所以护照只需在你重新入境美国当天有效。你的护照有效期至 {d}。",
  "{c} is on ICE's six-month exemption list, so your passport only needs to be valid through the day you re-enter the U.S. It expires {d}, so start the renewal soon.":
    "{c}在 ICE 的六个月豁免名单上，所以护照只需在你重新入境美国当天有效。你的护照 {d} 到期，请尽快开始续办。",
  "To re-enter, your passport must be valid for six months after you come back on {d}: that is through {d}. Yours expires {d}. Renew it before you travel.":
    "重新入境时，护照须在你 {d1} 返美之后仍有六个月有效期，也就是至少到 {d2}。你的护照 {d3} 到期，请在出行前续办。",
  "To re-enter the U.S. after a trip, your passport must be valid for at least six months past the re-entry date. Yours expires {d}, so renew it before you travel.":
    "出行后重新入境美国时，护照须在入境日之后仍有至少六个月有效期。你的护照 {d} 到期，请在出行前续办。",
  "To re-enter the U.S., your passport must be valid for six months past your re-entry date. Yours is good until {d}.":
    "重新入境美国时，护照须在入境日之后仍有六个月有效期。你的护照有效期至 {d}。",
  "Your visa expired on {d}. That's OK while you stay in the U.S., but you can't come back from {c} on {d} without a new one. Book a visa appointment at AIT Taipei before you go.":
    "你的签证已于 {d1} 过期。人在美国期间没有关系，但 {d2} 从{c1}返美时必须持新签证。出发前请预约 AIT Taipei 的签证面谈。",
  "Your visa expired on {d}. That's OK while you stay in the U.S., but you can't come back from {c} on {d} without a new one. Book a visa appointment before you go.":
    "你的签证已于 {d1} 过期。人在美国期间没有关系，但 {d2} 从{c1}返美时必须持新签证。出发前请预约签证面谈。",
  "Your visa expired on {d}. That's OK while you stay in the U.S., but you can't come back from your trip on {d} without a new one. Book a visa appointment before you go.":
    "你的签证已于 {d1} 过期。人在美国期间没有关系，但 {d2} 返美时必须持新签证。出发前请预约签证面谈。",
  "Your visa expires {d}, before you come back from {c} on {d}. You need a valid visa on the day you re-enter, so renew it during the trip or return earlier.":
    "你的签证 {d1} 到期，早于你 {d2} 从{c1}返美的日期。重新入境当天必须持有效签证，请在行程中续签或提前返回。",
  "Your visa is valid until {d}, which covers your return from {c} on {d}.": "你的签证有效期至 {d1}，可以覆盖你 {d2} 从{c1}返美。",
  "Your visa is valid until {d}, which covers your return from your trip on {d}.": "你的签证有效期至 {d1}，可以覆盖你 {d2} 返美。",
  "Your visa is valid until {d}. You can travel abroad and come back on it until then.": "你的签证有效期至 {d}。在此之前可以凭它出境并返美。",
  "Your visa expired {d}, but a {n} days trip to {c} is under {n} days, so you can come back on it with a valid I-20 and an unexpired I-94. Confirm with your DSO before you go.":
    "你的签证已于 {d} 过期，但前往{c}的 {n1} 天行程不足 {n2} 天，可凭有效的 I-20 和未过期的 I-94 用它返美。出发前请与 DSO 确认。",
  "Add the date your DSO last signed page {n} of your I-20. To re-enter the U.S. the signature must be less than {n} months old.":
    "请添加 DSO 最近一次在 I-20 第 {n1} 页签名的日期。重新入境美国时，签名须在 {n2} 个月以内。",
  "Your DSO's signature from {d} was valid {n} months and ran out on {d}. It does not affect your stay, but get a new one before you leave the U.S.":
    "DSO 于 {d1} 的签名有效期为 {n1} 个月，已于 {d2} 过期。这不影响你在美停留，但离开美国前请取得新签名。",
  "Your travel signature is valid {n} months, until {d}. You come back from {c} on {d}, {n} days after it expires. Ask your DSO to sign your I-20 again before you fly on {d}.":
    "你的旅行签名有效期为 {n1} 个月，至 {d1}。你 {d2} 从{c1}返美，那时签名已过期 {n2} 天。请在 {d3} 出发前请 DSO 重新在 I-20 上签名。",
  "Your travel signature is valid {n} months, until {d}. You come back from {c} on {d}, {n} day after it expires. Ask your DSO to sign your I-20 again before you fly on {d}.":
    "你的旅行签名有效期为 {n1} 个月，至 {d1}。你 {d2} 从{c1}返美，那时签名已过期 {n2} 天。请在 {d3} 出发前请 DSO 重新在 I-20 上签名。",
  "Your travel signature is valid {n} months, until {d}. If you plan to travel after that, ask your DSO for a new one first.":
    "你的旅行签名有效期为 {n} 个月，至 {d}。如果计划在那之后出行，请先请 DSO 重新签名。",
  "Signed {d} and valid {n} months for re-entry, until {d}.": "{d1} 签名，重新入境有效期 {n1} 个月，至 {d2}。",
  "You are admitted for as long as you keep your F-1 status, with no fixed end date. A federal court vacated the fixed-date admission rule on {d}; it is on appeal watch, so Anchor keeps tracking it.":
    "只要保持 F-1 身份，你就可以一直停留，没有固定结束日期。联邦法院已于 {d} 撤销固定入境期限规则；该案仍在上诉观察中，Anchor 会持续跟踪。",
  "Your I-94 shows you were admitted until {d}. Staying past that date puts your status at risk. Contact your DSO today.":
    "你的 I-94 显示准许停留至 {d}。超过该日期停留会危及你的身份，请今天就联系 DSO。",
  "Your I-94 shows you are admitted until {d}. Talk to your DSO now about extending your stay or leaving on time.":
    "你的 I-94 显示准许停留至 {d}。请现在就与 DSO 商量延期或按时离境。",
  "Your I-94 shows you are admitted until {d}.": "你的 I-94 显示准许停留至 {d}。",
  "No OPT card yet. Your OPT filing window opens {d}.": "还没有 OPT 卡。你的 OPT 申请窗口在 {d} 开启。",
  "Your OPT filing window opens {d}.": "你的 OPT 申请窗口在 {d} 开启。",
  "Your {c} passport expires {d}. {c} is on ICE's exemption list, so it only has to be valid on the day you re-enter the U.S., but renewing six months ahead keeps every trip simple.":
    "你的{c1}护照 {d} 到期。{c1}在 ICE 豁免名单上，护照只需在重新入境美国当天有效，但提前六个月续办会让每次出行都更省心。",
  "Your {c} passport expires {d}. To re-enter the U.S. it must be valid for six months past your re-entry date, so after {d} any trip abroad puts your return at risk.":
    "你的{c1}护照 {d1} 到期。重新入境美国时，护照须在入境日之后仍有六个月有效期，所以 {d2} 之后任何出国行程都可能影响你返美。",
  "Check renewal processing times with the {c} consulate or representative office": "向{c}的领事馆或代表处查询续办所需时间",
  "Your F-1 visa expired {d}. That is fine while you stay in the U.S., but you need a valid visa to come back from {c} on {d}.":
    "你的 F-1 签证已于 {d1} 过期。人在美国期间没有关系，但 {d2} 从{c1}返美需要有效签证。",
  "Your F-1 visa expires {d}. That is fine while you stay in the U.S., but you need a valid visa to come back from {c} on {d}.":
    "你的 F-1 签证 {d1} 到期。人在美国期间没有关系，但 {d2} 从{c1}返美需要有效签证。",
  "Book an F-1 visa appointment at AIT Taipei": "预约 AIT Taipei 的 F-1 签证面谈",
  "Your OPT card expires {d}. After that day you can no longer work on it, and you generally have {n} days to leave, transfer or change status.":
    "你的 OPT 卡 {d} 到期。此后不能再凭它工作，你通常有 {n} 天时间离境、转学或变更身份。",
  "OPT unemployment limit: {n} days left": "OPT 失业天数：剩余 {n} 天",
  "OPT unemployment limit: {n} day left": "OPT 失业天数：剩余 {n} 天",
  "Your work authorization ended on {d}. You generally have {n} days from then to leave, transfer or change status, so plan the next step with your DSO now.":
    "你的工作许可已于 {d} 结束。从那天起你通常有 {n} 天时间离境、转学或变更身份，请现在就与 DSO 规划下一步。",
  "You have used {n} of {n} unemployment days.": "你已使用 {n2} 天失业额度中的 {n1} 天。",
  "{n} unemployment days left": "剩余 {n} 天失业额度",
  "{n} unemployment day left": "剩余 {n} 天失业额度",

  // Travel check
  "{n} check passed, {n} to fix": "{n} 项通过，{n} 项待处理",
  "{n} checks passed, {n} to fix": "{n} 项通过，{n} 项待处理",
  "Fix {n} thing before you fly": "出发前需处理 {n} 件事",
  "Fix {n} things before you fly": "出发前需处理 {n} 件事",
  "Check {n} thing before you fly": "出发前需核对 {n} 件事",
  "Check {n} things before you fly": "出发前需核对 {n} 件事",
  "{n} checks, each with its source": "{n} 项检查，每项都附来源",
  "{n} check, each with its source": "{n} 项检查，每项都附来源",
  "{n} steps, in date order": "{n} 个步骤，按日期排序",
  "{n} step, in date order": "{n} 个步骤，按日期排序",
  "Added {n} steps to your timeline.": "已将 {n} 个步骤加入你的时间线。",
  "Added {n} step to your timeline.": "已将 {n} 个步骤加入你的时间线。",
  "Signed {d}, so it runs out {d}: {n} days before you return on {d}.": "{d1} 签名，所以 {d2} 到期：比你 {d3} 返美早 {n1} 天。",
  "Signed {d}, so it runs out {d}: {n} day before you return on {d}.": "{d1} 签名，所以 {d2} 到期：比你 {d3} 返美早 {n1} 天。",
  "Signed {d} and valid {n} months, through {d}. That covers your return on {d}.": "{d1} 签名，有效 {n1} 个月，至 {d2}，可以覆盖你 {d3} 返美。",
  "Signed {d} and valid {n} months ({n} while on OPT), through {d}. That covers your return on {d}.":
    "{d1} 签名，有效 {n1} 个月（OPT 期间为 {n2} 个月），至 {d2}，可以覆盖你 {d3} 返美。",
  "Your travel signature runs out {d}, before you return on {d}. DSOs take 5-10 business days and you fly on {d}, so ask today and request expedited handling.":
    "你的旅行签名 {d1} 到期，早于你 {d2} 返美。DSO 一般需要 5 到 10 个工作日，而你 {d3} 就要出发，请今天就申请并要求加急处理。",
  "Your travel signature runs out {d}, before you return on {d}. DSOs take 5-10 business days, so ask at least {n} business days before your {d} flight.":
    "你的旅行签名 {d1} 到期，早于你 {d2} 返美。DSO 一般需要 5 到 10 个工作日，请在 {d3} 的航班前至少 10 个工作日申请。",
  "There is no travel signature date on file for your I-20. DSOs take 5-10 business days and you fly on {d}, so ask today and request expedited handling.":
    "你的 I-20 没有旅行签名日期记录。DSO 一般需要 5 到 10 个工作日，而你 {d} 就要出发，请今天就申请并要求加急处理。",
  "There is no travel signature date on file for your I-20. DSOs take 5-10 business days, so ask at least {n} business days before your {d} flight.":
    "你的 I-20 没有旅行签名日期记录。DSO 一般需要 5 到 10 个工作日，请在 {d} 的航班前至少 10 个工作日申请。",
  "{c} is on ICE's six-month exemption list, so your passport only has to be valid through your return on {d}. It expires {d}.":
    "{c}在 ICE 的六个月豁免名单上，所以护照只需在你 {d1} 返美时有效。你的护照 {d2} 到期。",
  "{c} is exempt from the six-month rule, but your passport expires {d}, before your return on {d}.":
    "{c}不受六个月规则限制，但你的护照 {d1} 到期，早于你 {d2} 返美。",
  "Six-month rule: it must be valid through {d}, six months after your return. It expires {d}.":
    "六个月规则：护照须有效至 {d1}，即返美后六个月。你的护照 {d2} 到期。",
  "{c} is not on the exemption list, so the six-month rule applies: it must be valid through {d}. It expires {d}.":
    "{c}不在豁免名单上，适用六个月规则：护照须有效至 {d1}。你的护照 {d2} 到期。",
  "Your passport country is not on the exemption list, so the six-month rule applies: it must be valid through {d}. It expires {d}.":
    "你的护照签发国不在豁免名单上，适用六个月规则：护照须有效至 {d1}。你的护照 {d2} 到期。",
  "To re-enter on {d} your passport must be valid through {d}; it expires {d}.": "要在 {d1} 重新入境，护照须有效至 {d2}；你的护照 {d3} 到期。",
  "Ask the {c} embassy or consulate how long a renewal takes": "向{c}的使领馆询问续办需要多长时间",
  "Ask your country's embassy or consulate how long a renewal takes": "向你所在国家的使领馆询问续办需要多长时间",
  "Valid through {d}, which covers your return on {d}.": "有效期至 {d1}，可以覆盖你 {d2} 返美。",
  "Expired {d}. That is fine while you stay in the U.S., but you need a valid visa to come back from {c}.":
    "已于 {d} 过期。人在美国期间没有关系，但从{c}返美需要有效签证。",
  "Expires {d}, before your return. That is fine while you stay in the U.S., but you need a valid visa to come back from {c}.":
    "{d} 到期，早于你返美。人在美国期间没有关系，但从{c}返美需要有效签证。",
  "Book a visa appointment at AIT Taipei": "预约 AIT Taipei 的签证面谈",
  "Book a visa appointment at {c}": "在{c}预约签证面谈",
  "Your F-1 visa expired {d}, and a visa can only be renewed outside the U.S. Book the interview now so the new visa is in your passport before you fly back on {d}.":
    "你的 F-1 签证已于 {d1} 过期，而签证只能在美国境外续签。请现在就预约面谈，确保在 {d2} 返美前新签证已贴在护照上。",
  "Your F-1 visa expires {d}, and a visa can only be renewed outside the U.S. Book the interview now so the new visa is in your passport before you fly back on {d}.":
    "你的 F-1 签证 {d1} 到期，而签证只能在美国境外续签。请现在就预约面谈，确保在 {d2} 返美前新签证已贴在护照上。",
  "Book the earliest interview slot after you land on {d}": "{d} 落地后预约最早的面谈时段",
  "{n} days abroad, within the five-month limit (which would fall on {d}).": "在海外 {n} 天，未超过五个月上限（上限日为 {d}）。",
  "{n} days abroad passes the five-month limit on {d}. Longer absences can require a new I-20.": "在海外 {n} 天，超过 {d} 的五个月上限。离境更久可能需要新的 I-20。",
  "Return by {d}, or ask your DSO about a new I-20": "在 {d} 前返回，或向 DSO 咨询新的 I-20",
  "You would be out of the U.S. from {d} to {d}. F-1 students can generally re-enter after five months or less; a longer absence can require a new I-20.":
    "你将在 {d1} 至 {d2} 期间离开美国。F-1 学生离境五个月或以内一般可以重新入境；离境更久可能需要新的 I-20。",
  "Move your return to {d} or earlier if you can": "如果可以，把返程改到 {d} 或更早",
  "You return {d}, {n} days before your program ends on {d}.": "你 {d1} 返回，比项目结束日期 {d2} 早 {n1} 天。",
  "You return {d}, {n} day before your program ends on {d}.": "你 {d1} 返回，比项目结束日期 {d2} 早 {n1} 天。",
  "You return {d}, after your program ends on {d}. Re-entry after that needs approved OPT and your EAD card.":
    "你 {d1} 返回，晚于项目结束日期 {d2}。之后重新入境需要已获批的 OPT 和 EAD 卡。",
  "Your program ends {d} and you plan to return on {d}. Without approved OPT and an EAD you may not be able to re-enter in F-1 status.":
    "你的项目 {d1} 结束，计划 {d2} 返回。没有获批的 OPT 和 EAD，你可能无法以 F-1 身份重新入境。",
  "Admitted until {d}, after your return on {d}.": "准许停留至 {d1}，晚于你 {d2} 返美。",
  "Your I-94 shows {d}, before your return. F-1 students are normally admitted for D/S: ask your DSO to review it.":
    "你的 I-94 显示 {d}，早于你返美。F-1 学生通常按 D/S 准许停留，请 DSO 帮你核查。",
  "You show these at the port of entry when you return on {d}. Keep them in your carry-on.": "你 {d} 返美时要在入境口岸出示这些文件，请放在随身行李中。",
  "Trip from {d} to {d}.": "行程：{d} 至 {d}。",
  "{n} of {n} days": "{n} / {n} 天",
  "Checked against your trip to Other, back {d}.": "已按你 {d} 返回的行程检查。",
  "Checked against your trip to Other, back {d}. EAD not needed yet.": "已按你 {d} 返回的行程检查。EAD 暂不需要。",
  "You have used {n} of {n} unemployment days. Report any new job in the SEVP Portal as soon as you start so the count stops.":
    "你已使用 {n2} 天失业额度中的 {n1} 天。找到新工作后请立即在 SEVP Portal 报告，计数才会停止。",
  "You have used {n} of {n} unemployment days. That is the maximum, and it puts your F-1 status at risk. Contact your DSO today.":
    "你已使用 {n2} 天失业额度中的 {n1} 天。这已是上限，会危及你的 F-1 身份，请今天就联系 DSO。",
  "You have used {n} of {n} unemployment days on OPT. Contact your DSO today.": "你在 OPT 期间已使用 {n2} 天失业额度中的 {n1} 天，请今天就联系 DSO。",
  "You have used {n} of {n} unemployment days on OPT. Unemployed every day from today, you would reach the limit on this date.":
    "你在 OPT 期间已使用 {n2} 天失业额度中的 {n1} 天。如果从今天起一直没有工作，你会在这一天达到上限。",
  "You have used {n} of {n} unemployment days on OPT. Unemployed every day from {d}, you would reach the limit on this date.":
    "你在 OPT 期间已使用 {n2} 天失业额度中的 {n1} 天。如果从 {d} 起一直没有工作，你会在这一天达到上限。",
  "Your work authorization ends {d}.": "你的工作许可 {d} 结束。",
  "You can start working on {d}, and the card runs until {d}.": "你可以从 {d1} 开始工作，卡片有效期至 {d2}。",
  "You can work in your field of study until {d}.": "在 {d} 之前，你可以从事与专业相关的工作。",
  "Your DSO's signature from {d} was valid {n} months while you are on OPT and ran out on {d}. It does not affect your stay, but get a new one before you leave the U.S.":
    "DSO 于 {d1} 的签名在 OPT 期间有效期为 {n1} 个月，已于 {d2} 过期。这不影响你在美停留，但离开美国前请取得新签名。",
  "Your travel signature is valid {n} months while you are on OPT, until {d}. If you plan to travel after that, ask your DSO for a new one first.":
    "OPT 期间你的旅行签名有效期为 {n} 个月，至 {d}。如果计划在那之后出行，请先请 DSO 重新签名。",
  "Signed {d} and valid {n} months while you are on OPT for re-entry, until {d}.": "{d1} 签名，OPT 期间重新入境有效期 {n1} 个月，至 {d2}。",
  "Book a visa appointment at a U.S. embassy or consulate": "在美国使领馆预约签证面谈",
  "Expired {d}. That is fine while you stay in the U.S., but you need a valid visa to come back from your destination.":
    "已于 {d} 过期。人在美国期间没有关系，但返美需要有效签证。",
  "Expires {d}, before your return. That is fine while you stay in the U.S., but you need a valid visa to come back from your destination.":
    "{d} 到期，早于你返美。人在美国期间没有关系，但返美需要有效签证。",
  "Your F-1 visa expired {d}. That is fine while you stay in the U.S., but you need a valid visa to come back from Other on {d}.":
    "你的 F-1 签证已于 {d1} 过期。人在美国期间没有关系，但 {d2} 返美需要有效签证。",
  "Your F-1 visa expired {d}. That is fine while you stay in the U.S., but you need a valid visa to come back from your trip on {d}.":
    "你的 F-1 签证已于 {d1} 过期。人在美国期间没有关系，但 {d2} 返美需要有效签证。",
  "Your visa expired on {d}. That's OK while you stay in the U.S., but you can't come back from Other on {d} without a new one. Book a visa appointment at AIT Taipei before you go.":
    "你的签证已于 {d1} 过期。人在美国期间没有关系，但 {d2} 返美时必须持新签证。出发前请预约 AIT Taipei 的签证面谈。",
  "Your passport expires {d}, before you come back from Other on {d}. Renew it before you fly.": "你的护照 {d1} 到期，早于你 {d2} 返美的日期。请在出发前续办。",
  "Your visa is valid until {d}, which covers your return from Other on {d}.": "你的签证有效期至 {d1}，可以覆盖你 {d2} 返美。",
  "Your visa expires {d}, but a {n} days trip to {c} is under {n} days, so you can come back on it with a valid I-20 and an unexpired I-94. Confirm with your DSO before you go.":
    "你的签证 {d} 到期，但前往{c}的 {n1} 天行程不足 {n2} 天，可凭有效的 I-20 和未过期的 I-94 用它返美。出发前请与 DSO 确认。",
  "Automatic revalidation only covers trips under {n} days.": "签证自动重新生效只适用于 {n} 天以内的行程。",
  "Automatic revalidation only covers trips under {n} days; this one is {n}.": "签证自动重新生效只适用于 {n1} 天以内的行程，而这次是 {n2} 天。",
};

for (const k of Object.keys(TEMPLATES)) if (!TEMPLATES[k]) delete TEMPLATES[k];

export const DICT = { ...COUNTRY_ZH, ...RULE_ZH, ...UI, ...TEMPLATES };

/* ---------- regex patterns: names, recursive pieces, odd shapes ---------- */
const GREETING = { morning: "早上好", afternoon: "下午好", evening: "晚上好" };
const STATUS_WORD = { Ready: "就绪", "Needs attention": "需要关注", "Action needed": "需要处理", "Not needed yet": "暂不需要" };

export const PATTERNS = [
  [/^Good (morning|afternoon|evening), (.+)$/, (m) => `${GREETING[m[1]]}，${m[2]}`],
  [/^Hi (.+?)\. What do you want to know\?$/, (m) => `${m[1]}，你好！你想了解什么？`],
  [/^I answer from (\d+) official F-1 rules and your own dates\. If the rules don't cover it, I'll say so and point you to your DSO\.$/,
    (m) => `我只依据 ${m[1]} 条官方 F-1 规则和你自己的日期回答。规则里没有的内容，我会直接说明并建议你咨询 DSO。`],
  [/^Grounded in (\d+) official rules?$/, (m) => `依据 ${m[1]} 条官方规则`],
  [/^Mark (.+) done$/, (m, t) => `将“${t(m[1])}”标记为完成`],
  [/^Rule: (.+)$/, (m, t) => `规则：${t(m[1])}`],
  [/^Due (.+)$/, (m, t) => `截止 ${t(m[1])}`],
  [/^by (.+)$/, (m, t) => `截止 ${t(m[1])}`],
  [/^Next payment (.+)$/, (m, t) => `下次还款 ${t(m[1])}`],
  [/^Spring installment (.+)$/, (m, t) => `春季分期 ${t(m[1])}`],
  [/^Run agent on: (.+)$/, (m, t) => `运行智能体：${t(m[1])}`],
  [/^Go to (.+)$/, (m, t) => `前往${t(m[1])}`],
  [/^Last scan: (.+)$/, (m) => `上次扫描：${zhTime(m[1])}`],
  [/^clock set to (.+)$/, (m, t) => `日期设定为 ${t(m[1])}`],
  [/^live clock (.+)$/, (m, t) => `实时时钟 ${t(m[1])}`],
  [/^Added “(.+)” to your timeline\.$/, (m, t) => `已将“${t(m[1])}”加入你的时间线。`],
  [/^(\d+) new updates? found\.$/, (m) => `发现 ${m[1]} 条新更新。`],
  [/^(.+): (Ready|Needs attention|Action needed|Not needed yet)\. Go to card\.$/, (m, t) => `${t(m[1])}：${STATUS_WORD[m[2]]}。跳到卡片。`],
  [/^(Passport|Visa stamp|I-20|I-94 record|OPT card) (expired|expires in|expires) (.+?)( ago)?$/,
    (m, t) => (m[2] === "expires in" ? `${t(m[1])}还有 ${t(m[3])} 到期` : m[2] === "expired" ? `${t(m[1])}已过期 ${t(m[3])}` : `${t(m[1])}${t(m[3])}到期`)],
  [/^(\d+)-day trip(?: to (.+))?$/, (m, t) => (m[2] ? `${m[1]} 天${t(m[2])}之行` : `${m[1]} 天行程`)],
  [/^expires in (.+)$/, (m, t) => `还有 ${t(m[1])} 到期`],
  [/^expired (.+) ago$/, (m, t) => `已过期 ${t(m[1])}`],
  [/^You fly (.+)$/, (m, t) => `${t(m[1])}出发`],
  [/^(Expired (.+?)|Expires (.+?), before your return), but automatic visa revalidation covers a (\d+)-day trip to (.+)\. Carry your I-20 and I-94 record\.$/,
    (m, t) => `${visaWhen(m)}，但签证自动重新生效可覆盖这次 ${m[4]} 天的${t(m[5])}之行。请携带 I-20 和 I-94 记录。`],
  [/^(Expired (.+?)|Expires (.+?), before your return)\. Automatic visa revalidation can cover this (\d+)-day trip to (.+), but only with a valid I-20 travel signature\.$/,
    (m, t) => `${visaWhen(m)}。签证自动重新生效可以覆盖这次 ${m[4]} 天的${t(m[5])}之行，但前提是 I-20 旅行签名有效。`],
  [/^Departed (.+)$/, (m, t) => `${t(m[1])}已出发`],
  [/^Class (.+)$/, (m) => `身份类别 ${m[1]}`],
  [/^(.+) \((\$[\d,]+)\)$/, (m, t) => `${t(m[1])}（${m[2]}）`],
  [/^Trip from (.+?) to (.+?)\. (.+)$/, (m, t) =>
    `行程：${t(m[1])} 至 ${t(m[2])}。${m[3].split(". ").map((p) => labelDate(p, t)).join("。")}`],
  [/^Live answer unavailable \((.+)\)\. The offline engine answered instead\.$/, (m) => `在线回答不可用（${m[1]}），已改由离线引擎回答。`],
  [/^(Qoder · live) · (\d+)s$/, (m) => `Qoder · 在线 · ${m[2]} 秒`],
  [/^(\d+)s$/, (m) => `${m[1]} 秒`],
  [/^((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}), (\d{1,2}:\d{2} [AP]M)$/, (m) => `${zhDate(m[1])} ${zhTime(m[2])}`],
];

// "Expired Nov 30, 2026" / "Expires Jan 3, 2027, before your return" at the start of a visa check.
const visaWhen = (m) => (m[2] ? `已于 ${zhDate(m[2])} 过期` : `${zhDate(m[3])} 到期，早于你返美`);

// "Visa expired Nov 30" -> "签证已过期 11月30日" (labels in the trip strip's spoken summary).
function labelDate(piece, t) {
  const m = /^(.+?) ((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{1,2}(?:, \d{4})?)\.?$/.exec(piece);
  return m ? `${t(m[1])} ${zhDate(m[2])}` : t(piece);
}

