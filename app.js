const reportDateInput = document.querySelector("#reportDate");
const messengerInput = document.querySelector("#messengerInput");
const jiraInput = document.querySelector("#jiraInput");
const apiKeyInput = document.querySelector("#apiKeyInput");
const apiKeyStatus = document.querySelector("#apiKeyStatus");
const reportOutput = document.querySelector("#reportOutput");
const reportMode = document.querySelector("#reportMode");
const apiNotice = document.querySelector("#apiNotice");
const statusMessage = document.querySelector("#statusMessage");
const summaryTableBody = document.querySelector("#summaryTableBody");
const generatedAt = document.querySelector("#generatedAt");
const outputTitle = document.querySelector("#outputTitle");
const downloadButton = document.querySelector("#downloadButton");
const API_KEY_STORAGE_KEY = "securex_api_key";
const MODEL_NAME = "gpt-4o-mini";

document.querySelector("#loadSampleButton").addEventListener("click", loadSampleData);
document.querySelector("#generateButton").addEventListener("click", generateAIReport);
document.querySelector("#localSampleButton").addEventListener("click", generateLocalSampleReport);
document.querySelector("#saveApiKeyButton").addEventListener("click", saveApiKey);
document.querySelector("#deleteApiKeyButton").addEventListener("click", deleteApiKey);
document.querySelector("#copyButton").addEventListener("click", copyReport);
downloadButton.addEventListener("click", downloadReportAsText);
document.querySelector("#resetButton").addEventListener("click", resetForm);

reportDateInput.value = getTodayText();
loadSavedApiKey();

async function loadSampleData() {
  try {
    const [messengerResponse, jiraResponse] = await Promise.all([
      fetch("./messenger_chat_sample.txt"),
      fetch("./jira_task_sample.csv")
    ]);

    if (!messengerResponse.ok || !jiraResponse.ok) {
      throw new Error("샘플 파일을 읽을 수 없습니다.");
    }

    messengerInput.value = await messengerResponse.text();
    jiraInput.value = await jiraResponse.text();
    showStatus("샘플 데이터를 입력 영역에 불러왔습니다.");
  } catch (error) {
    showStatus("샘플 데이터 불러오기에 실패했습니다. README의 실행 방법처럼 로컬 서버로 실행해 주세요.");
  }
}

function loadSavedApiKey() {
  const savedKey = localStorage.getItem(API_KEY_STORAGE_KEY);

  if (savedKey) {
    apiKeyInput.value = savedKey;
  }

  updateApiKeyStatus();
}

function saveApiKey() {
  const value = apiKeyInput.value.trim();

  if (!value) {
    showStatus("API Key를 입력해 주세요.");
    return;
  }

  localStorage.setItem(API_KEY_STORAGE_KEY, value);
  updateApiKeyStatus();
  showStatus("API Key를 저장했습니다.");
}

function deleteApiKey() {
  localStorage.removeItem(API_KEY_STORAGE_KEY);
  apiKeyInput.value = "";
  updateApiKeyStatus();
  showStatus("API Key를 삭제했습니다.");
}

function updateApiKeyStatus() {
  const isSaved = Boolean(localStorage.getItem(API_KEY_STORAGE_KEY));
  apiKeyStatus.textContent = isSaved ? "API Key 설정됨" : "API Key 미설정";
}

function hasApiKey() {
  return Boolean(localStorage.getItem(API_KEY_STORAGE_KEY));
}

async function generateAIReport() {
  if (!hasApiKey()) {
    reportMode.textContent = "보고서 생성 방식: 대기 중";
    apiNotice.textContent = "AI 보고서 생성은 API Key가 필요합니다.";
    reportOutput.textContent = "API Key가 설정되지 않았습니다. 먼저 API Key를 입력해 주세요.";
    showStatus("API Key가 설정되지 않았습니다. 먼저 API Key를 입력해 주세요.");
    return;
  }

  const reportDate = reportDateInput.value || "작성일 미입력";
  const messengerText = messengerInput.value.trim();
  const jiraText = jiraInput.value.trim();

  if (!messengerText && !jiraText) {
    showStatus("메신저 대화 내용 또는 JIRA 업무 데이터를 입력해 주세요.");
    return;
  }

  reportMode.textContent = "보고서 생성 방식: AI 보고서 생성";
  apiNotice.textContent = "OpenAI API를 호출해 보고서를 생성합니다.";
  reportOutput.textContent = "AI 보고서를 생성 중입니다...";
  showStatus("AI 보고서를 생성 중입니다...");

  try {
    const report = await createAIReport(reportDate, messengerText, jiraText);
    const summaryRows = buildSummaryRows(messengerText, jiraText);
    renderSummaryTable(summaryRows);
    renderReport(report, reportDate);
    showStatus("AI 보고서를 생성했습니다.");
  } catch (error) {
    const message = getUserFriendlyErrorMessage(error);
    reportOutput.textContent = message;
    showStatus(message);
  }
}

async function createAIReport(reportDate, messengerText, jiraText) {
  const apiKey = localStorage.getItem(API_KEY_STORAGE_KEY);
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: MODEL_NAME,
      temperature: 0.3,
      messages: [
        {
          role: "system",
          content: "당신은 SecureX 기술지원팀의 일일 업무보고서 작성 전문가입니다. 입력 데이터에 없는 사실을 추측하지 말고 '추가 확인 필요'라고 표시하세요. 고객명, 계정, IP, 내부 URL, API Key 등 민감정보가 있으면 '마스킹 필요'라고 표시하세요."
        },
        {
          role: "user",
          content: `작성일: ${reportDate}\n\n메신저 대화 내용:\n${messengerText || "메신저 대화 내용 없음"}\n\nJIRA 업무 데이터:\n${jiraText || "JIRA 업무 데이터 없음"}\n\n아래 형식에 맞춰 팀장에게 공유할 수 있는 일일 업무보고서 초안을 한국어로 작성하세요.\n\n[일일 업무 요약]\n- 핵심 내용 요약\n- 오늘의 주요 성과와 이슈를 간단히 정리\n\n[주요 완료 업무]\n- 완료된 업무 목록\n- 사실 확인이 어려운 내용은 '추가 확인 필요'로 표시\n\n[진행 중 업무]\n- 현재 진행 중인 업무 목록\n- 담당자나 일정이 확인되지 않는 경우 '추가 확인 필요'로 표시\n\n[지연/이슈 사항]\n- 지연되거나 문제가 있는 업무\n- 민감정보는 '마스킹 필요'로 표시\n\n[내일 예정 업무]\n- 다음 날 확인하거나 진행할 업무\n- 확인되지 않는 세부 사항은 '추가 확인 필요'로 표시\n\n[지원 필요 사항]\n- 필요한 지원 또는 협조 요청 사항\n- 민감정보는 '마스킹 필요'로 표시\n\n[내부 공유 메모]\n- 참고할 메모나 전달 사항\n- 입력 데이터에 없는 내용은 '추가 확인 필요'로 표시`
        }
      ]
    })
  });

  if (!response.ok) {
    throw new Error(`HTTP_${response.status}`);
  }

  const data = await response.json();
  const reportText = data?.choices?.[0]?.message?.content?.trim();

  if (!reportText) {
    throw new Error("EMPTY_RESPONSE");
  }

  return reportText;
}

function getUserFriendlyErrorMessage(error) {
  if (error.message === "HTTP_401") {
    return "API Key가 유효하지 않습니다.";
  }

  if (error.message === "HTTP_429") {
    return "API 호출 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.";
  }

  if (error.message.startsWith("HTTP_5") || error.message.startsWith("HTTP_4")) {
    const statusCode = Number(error.message.replace("HTTP_", ""));
    if (statusCode >= 500 && statusCode < 600) {
      return "OpenAI 서버 오류입니다. 잠시 후 다시 시도해 주세요.";
    }
  }

  if (error.message === "EMPTY_RESPONSE") {
    return "보고서 생성 결과를 받지 못했습니다. 잠시 후 다시 시도해 주세요.";
  }

  return "보고서 생성 중 문제가 발생했습니다. 입력값과 API Key를 확인해 주세요.";
}

function generateBasicReport() {
  const reportDate = reportDateInput.value || "작성일 미입력";
  const messengerText = messengerInput.value.trim();
  const jiraText = jiraInput.value.trim();

  if (!messengerText && !jiraText) {
    showStatus("메신저 대화 내용 또는 JIRA 업무 데이터를 입력해 주세요.");
    return;
  }

  const jiraTasks = parseJiraCsv(jiraText);
  const inProgressTasks = jiraTasks.filter((task) => task.status !== "완료");
  const doneTasks = jiraTasks.filter((task) => task.status === "완료");
  const highPriorityTasks = jiraTasks.filter((task) => task.priority === "High");

  // OpenAI API 연결 전 단계이므로 JIRA 데이터를 기준으로 규칙 기반 초안을 만듭니다.
  const report = [
    "[SecureX 기술지원팀 일일 업무보고서]",
    "",
    `작성일: ${reportDate}`,
    "",
    "1. 금일 업무 요약",
    `- 전체 JIRA 업무: ${jiraTasks.length}건`,
    `- 완료 업무: ${doneTasks.length}건`,
    `- 진행/대기/예정 업무: ${inProgressTasks.length}건`,
    `- High 우선순위 업무: ${highPriorityTasks.length}건`,
    "",
    "2. 주요 진행 업무",
    ...makeTaskLines(inProgressTasks),
    "",
    "3. 완료 업무",
    ...makeTaskLines(doneTasks),
    "",
    "4. 메신저 기반 참고 내용",
    `- 입력된 메신저 대화 줄 수: ${countLines(messengerText)}줄`,
    "- 주요 이슈와 고객 회신 내용은 다음 단계의 OpenAI API 연동에서 자동 요약하도록 확장할 수 있습니다.",
    "",
    "5. 내일 확인 필요 사항",
    ...makeNextActionLines(inProgressTasks),
    "",
    "※ 현재 버전은 OpenAI API를 연결하지 않은 기본 화면 실습 버전입니다."
  ].join("\n");

  reportMode.textContent = "보고서 생성 방식: 기본 규칙 생성";
  apiNotice.textContent = "현재 기본 보고서는 API Key 없이 실행 가능합니다.";
  reportOutput.textContent = report;
  showStatus("보고서 초안을 생성했습니다.");
}

function generateLocalSampleReport() {
  const reportDate = reportDateInput.value || "작성일 미입력";
  const messengerText = messengerInput.value.trim();
  const jiraText = jiraInput.value.trim();

  if (!messengerText && !jiraText) {
    showStatus("로컬 샘플 보고서 생성을 위해 메신저 대화 내용 또는 JIRA 업무 데이터를 입력해 주세요.");
    return;
  }

  const jiraTasks = parseJiraCsv(jiraText);
  const doneTasks = jiraTasks.filter((task) => task.status === "완료");
  const inProgressTasks = jiraTasks.filter((task) => ["진행 중", "모니터링", "예정"].includes(task.status));
  const waitingOrIssueTasks = jiraTasks.filter(isWaitingOrIssueTask);
  const highPriorityTasks = jiraTasks.filter((task) => task.priority === "High");
  const tomorrowCheckTasks = jiraTasks.filter((task) => task.status !== "완료" && task.next_action);
  const messengerSummary = analyzeMessengerText(messengerText);
  const summaryRows = buildSummaryRows(messengerText, jiraText);
  const report = [
    `[일일 업무 요약]`,
    `- 작성일: ${reportDate}`,
    `- 전체 JIRA 업무 ${jiraTasks.length}건 중 완료 ${doneTasks.length}건, 진행 중 ${inProgressTasks.length}건, 대기 또는 이슈 ${waitingOrIssueTasks.length}건입니다.`,
    `- 우선순위가 높은 업무는 ${highPriorityTasks.length}건이며, 내일 확인해야 할 업무는 ${tomorrowCheckTasks.length}건입니다.`,
    `- 메신저 대화는 ${messengerSummary.lineCount}줄이며, 확인 관련 언급 ${messengerSummary.checkCount}회, 고객 관련 언급 ${messengerSummary.customerCount}회, 이슈 관련 언급 ${messengerSummary.issueCount}회가 감지되었습니다.`,
    "",
    `[주요 완료 업무]`,
    ...makeTaskLines(doneTasks),
    "",
    `[진행 중 업무]`,
    ...makeTaskLines(inProgressTasks),
    "",
    `[지연/이슈 사항]`,
    ...makeIssueLines(waitingOrIssueTasks, highPriorityTasks),
    "",
    `[내일 예정 업무]`,
    ...makeTomorrowLines(tomorrowCheckTasks),
    "",
    `[지원 필요 사항]`,
    ...makeSupportLines(waitingOrIssueTasks, highPriorityTasks),
    "",
    `[내부 공유 메모]`,
    "- 이 보고서는 OpenAI API를 호출하지 않는 로컬 샘플 보고서입니다.",
    "- API Key 없이 브라우저에서 입력된 샘플 데이터만 기준으로 생성되었습니다.",
    "- 메신저 대화의 세부 요약과 고객별 표현 정리는 다음 단계에서 OpenAI API 연동 후 고도화할 수 있습니다."
  ].join("\n");

  reportMode.textContent = "보고서 생성 방식: 로컬 샘플 생성";
  apiNotice.textContent = "로컬 샘플 보고서는 API Key 없이 실행 가능합니다.";
  renderSummaryTable(summaryRows);
  renderReport(report, reportDate);
  showStatus("OpenAI API 호출 없이 로컬 샘플 보고서를 생성했습니다.");
}

function parseJiraCsv(csvText) {
  const rows = csvText.split(/\r?\n/).filter((row) => row.trim());

  if (rows.length < 2) {
    return [];
  }

  const headers = parseCsvLine(rows[0]);

  return rows.slice(1).map((row) => {
    const values = parseCsvLine(row);
    return headers.reduce((task, header, index) => {
      task[header] = values[index] || "";
      return task;
    }, {});
  });
}

function parseCsvLine(row) {
  // 쉼표가 포함된 따옴표 필드를 처리하기 위한 간단한 CSV 줄 파서입니다.
  const result = [];
  let currentValue = "";
  let isInsideQuote = false;

  for (let index = 0; index < row.length; index += 1) {
    const letter = row[index];
    const nextLetter = row[index + 1];

    if (letter === `"` && isInsideQuote && nextLetter === `"`) {
      currentValue += `"`;
      index += 1;
    } else if (letter === `"`) {
      isInsideQuote = !isInsideQuote;
    } else if (letter === "," && !isInsideQuote) {
      result.push(currentValue);
      currentValue = "";
    } else {
      currentValue += letter;
    }
  }

  result.push(currentValue);
  return result;
}

function isWaitingOrIssueTask(task) {
  const issueText = `${task.status} ${task.priority} ${task.issue_summary} ${task.next_action}`;
  const issueKeywords = ["대기", "오류", "차단", "실패", "필요", "확인", "오탐", "미적용", "Offline"];

  return task.status === "대기" || issueKeywords.some((keyword) => issueText.includes(keyword));
}

function makeTaskLines(tasks) {
  if (tasks.length === 0) {
    return ["- 해당 업무 없음"];
  }

  return tasks.map((task) => {
    return `- [${task.ticket_id || "티켓 없음"}] ${task.title || "제목 없음"} / 담당: ${task.owner || "미지정"} / 상태: ${task.status || "미입력"} / 우선순위: ${task.priority || "미입력"} / 진행률: ${task.progress || "미입력"}`;
  });
}

function makeIssueLines(issueTasks, highPriorityTasks) {
  const issueLines = issueTasks.map((task) => {
    return `- [${task.ticket_id}] ${task.title} / 이슈: ${task.issue_summary || "상세 이슈 미입력"} / 다음 조치: ${task.next_action || "확인 필요"}`;
  });
  const highPriorityLines = highPriorityTasks.map((task) => {
    return `- High 우선순위: [${task.ticket_id}] ${task.title} / 담당: ${task.owner || "미지정"}`;
  });
  const mergedLines = [...new Set([...issueLines, ...highPriorityLines])];

  return mergedLines.length > 0 ? mergedLines : ["- 지연 또는 이슈 사항 없음"];
}

function makeTomorrowLines(tasks) {
  if (tasks.length === 0) {
    return ["- 내일 확인 예정 업무 없음"];
  }

  return tasks.map((task) => {
    return `- [${task.ticket_id}] ${task.title}: ${task.next_action}`;
  });
}

function makeSupportLines(issueTasks, highPriorityTasks) {
  const supportTargets = [...new Map([...issueTasks, ...highPriorityTasks].map((task) => [task.ticket_id, task])).values()];

  if (supportTargets.length === 0) {
    return ["- 별도 지원 요청 사항 없음"];
  }

  return supportTargets.map((task) => {
    return `- ${task.related_system || "관련 시스템 미입력"} / ${task.customer || "고객 정보 미입력"} / 담당 ${task.owner || "미지정"} 업무 지원 필요`;
  });
}

function makeNextActionLines(tasks) {
  const nextActions = tasks
    .map((task) => task.next_action)
    .filter(Boolean);

  if (nextActions.length === 0) {
    return ["- 추가 확인 사항 없음"];
  }

  return nextActions.map((action) => `- ${action}`);
}

function analyzeMessengerText(text) {
  return {
    lineCount: countLines(text),
    checkCount: countKeyword(text, "확인"),
    customerCount: countKeyword(text, "고객"),
    issueCount: countKeyword(text, "이슈") + countKeyword(text, "오류") + countKeyword(text, "실패")
  };
}

function countLines(text) {
  if (!text) {
    return 0;
  }

  return text.split(/\r?\n/).filter((line) => line.trim()).length;
}

function countKeyword(text, keyword) {
  return (text.match(new RegExp(keyword, "g")) || []).length;
}

async function copyReport() {
  const reportText = reportOutput.textContent.trim();
  const summaryText = generateSummaryText();

  if (!reportText || reportText === "작성일, 메신저 대화, JIRA 데이터를 입력한 뒤 보고서 생성 버튼을 누르세요.") {
    showStatus("복사할 보고서 내용이 없습니다.");
    return;
  }

  const fullReport = `${summaryText}\n\n${reportText}`;

  try {
    await navigator.clipboard.writeText(fullReport);
    showStatus("요약표와 보고서 본문을 클립보드에 복사했습니다.");
  } catch (error) {
    showStatus("브라우저 보안 정책으로 복사에 실패했습니다. 보고서 내용을 직접 선택해 복사해 주세요.");
  }
}

function downloadReportAsText() {
  const reportText = reportOutput.textContent.trim();
  const summaryText = generateSummaryText();

  if (!reportText || reportText === "작성일, 메신저 대화, JIRA 데이터를 입력한 뒤 보고서 생성 버튼을 누르세요.") {
    showStatus("다운로드할 보고서 내용이 없습니다.");
    return;
  }

  const reportDate = reportDateInput.value || getTodayText();
  const fileName = `securex_daily_report_${reportDate}.txt`;
  const fullText = `${summaryText}\n\n${reportText}`;
  const blob = new Blob([fullText], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showStatus("요약표와 보고서 본문을 TXT 파일로 다운로드했습니다.");
}

function resetForm() {
  reportDateInput.value = getTodayText();
  messengerInput.value = "";
  jiraInput.value = "";
  reportMode.textContent = "보고서 생성 방식: 대기 중";
  apiNotice.textContent = "로컬 샘플 보고서는 API Key 없이 실행 가능합니다.";
  reportOutput.textContent = "작성일, 메신저 대화, JIRA 데이터를 입력한 뒤 보고서 생성 버튼을 누르세요.";
  summaryTableBody.innerHTML = "";
  generatedAt.textContent = "";
  outputTitle.textContent = "보고서 출력 영역";
  showStatus("입력값과 보고서 출력 영역을 초기화했습니다.");
}

function renderSummaryTable(rows) {
  summaryTableBody.innerHTML = "";

  rows.forEach((row) => {
    const tr = document.createElement("tr");
    if (row.priority === "High") {
      tr.classList.add("high-priority");
    }

    tr.innerHTML = `
      <td>${row.type}</td>
      <td>${row.summary}</td>
      <td>${row.owner}</td>
      <td>${row.status}</td>
      <td>${row.priority}</td>
      <td>${row.nextAction}</td>
    `;

    summaryTableBody.appendChild(tr);
  });
}

function renderReport(reportText, reportDate) {
  reportOutput.textContent = reportText;
  outputTitle.textContent = reportDate ? `일일 업무보고서 (${reportDate})` : "보고서 출력 영역";
  generatedAt.textContent = `생성 시각: ${new Date().toLocaleString("ko-KR")}`;
}

function buildSummaryRows(messengerText, jiraText) {
  const jiraTasks = parseJiraCsv(jiraText);
  const doneTasks = jiraTasks.filter((task) => task.status === "완료");
  const inProgressTasks = jiraTasks.filter((task) => ["진행 중", "모니터링", "예정"].includes(task.status));
  const waitingOrIssueTasks = jiraTasks.filter(isWaitingOrIssueTask);
  const highPriorityTasks = jiraTasks.filter((task) => task.priority === "High");
  const tomorrowCheckTasks = jiraTasks.filter((task) => task.status !== "완료" && task.next_action);

  const rows = [
    ...doneTasks.slice(0, 3).map((task) => ({
      type: "완료 업무",
      summary: task.title || "추가 확인 필요",
      owner: task.owner || "추가 확인 필요",
      status: normalizeStatus(task.status || "추가 확인 필요"),
      priority: normalizePriority(task.priority),
      nextAction: task.next_action || "추가 확인 필요"
    })),
    ...inProgressTasks.slice(0, 3).map((task) => ({
      type: "진행 중 업무",
      summary: task.title || "추가 확인 필요",
      owner: task.owner || "추가 확인 필요",
      status: normalizeStatus(task.status || "추가 확인 필요"),
      priority: normalizePriority(task.priority),
      nextAction: task.next_action || "추가 확인 필요"
    })),
    ...waitingOrIssueTasks.slice(0, 3).map((task) => ({
      type: "지연/이슈 업무",
      summary: task.issue_summary || task.title || "추가 확인 필요",
      owner: task.owner || "추가 확인 필요",
      status: normalizeStatus(task.status || "대기"),
      priority: normalizePriority(task.priority),
      nextAction: task.next_action || "추가 확인 필요"
    })),
    ...tomorrowCheckTasks.slice(0, 3).map((task) => ({
      type: "내일 예정 업무",
      summary: task.title || "추가 확인 필요",
      owner: task.owner || "추가 확인 필요",
      status: normalizeStatus(task.status || "예정"),
      priority: normalizePriority(task.priority),
      nextAction: task.next_action || "추가 확인 필요"
    })),
    ...(highPriorityTasks.length > 0 ? [{
      type: "지원 필요 업무",
      summary: highPriorityTasks[0].title || "추가 확인 필요",
      owner: highPriorityTasks[0].owner || "추가 확인 필요",
      status: normalizeStatus(highPriorityTasks[0].status || "대기"),
      priority: normalizePriority(highPriorityTasks[0].priority),
      nextAction: highPriorityTasks[0].next_action || "추가 확인 필요"
    }] : [])
  ];

  if (rows.length === 0 && messengerText) {
    rows.push({
      type: "지원 필요 업무",
      summary: "메신저 대화에서 확인된 추가 지원 필요 사항 없음",
      owner: "추가 확인 필요",
      status: "추가 확인 필요",
      priority: "추가 확인 필요",
      nextAction: "추가 확인 필요"
    });
  }

  return rows;
}

function normalizeStatus(status) {
  if (["완료", "진행 중", "대기", "모니터링", "예정", "추가 확인 필요"].includes(status)) {
    return status;
  }

  return "추가 확인 필요";
}

function normalizePriority(priority) {
  if (["High", "Medium", "Low", "추가 확인 필요"].includes(priority)) {
    return priority;
  }

  return "추가 확인 필요";
}

function generateSummaryText() {
  const rows = Array.from(summaryTableBody.querySelectorAll("tr"));

  if (rows.length === 0) {
    return "업무 현황 요약표\n(내용 없음)";
  }

  const headerLine = "구분 | 주요 내용 | 담당자 | 상태 | 우선순위 | 다음 조치";
  const separatorLine = "---- | --------- | ----- | ---- | --------- | --------";
  const bodyLines = rows.map((row) => {
    const cells = Array.from(row.querySelectorAll("td"));
    return cells.map((cell) => cell.textContent.trim()).join(" | ");
  });

  return ["업무 현황 요약표", headerLine, separatorLine, ...bodyLines].join("\n");
}

function showStatus(message) {
  statusMessage.textContent = message;
}

function getTodayText() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}
