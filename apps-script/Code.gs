const SUBMISSIONS_FILE_NAME = "free-python-class-submissions.json";
const SUBMISSIONS_FILE_ID_PROPERTY = "SUBMISSIONS_FILE_ID";
const DIGEST_HANDLER = "sendWeeklyDigest";
const MAX_LEARNING_GOALS_LENGTH = 2000;

function doPost(e) {
  const parameters = submissionParameters_(e);
  const requestId = String(parameters.requestId || "").trim();

  if (!/^[A-Za-z0-9-]{1,100}$/.test(requestId)) {
    return submissionResponse_("", false);
  }

  try {
    const submission = validateSubmission_(parameters);
    submission.requestId = requestId;
    appendSubmission_(submission);
    return submissionResponse_(requestId, true);
  } catch (error) {
    console.error("Could not save a reservation submission.", error);
    return submissionResponse_(requestId, false);
  }
}

function submissionParameters_(event) {
  const parameters = Object.assign({}, event && event.parameter ? event.parameter : {});
  const postData = event && event.postData ? event.postData : null;

  if (!postData || typeof postData.contents !== "string") {
    return parameters;
  }

  const contentType = String(postData.type || "").toLowerCase();
  if (contentType.indexOf("application/x-www-form-urlencoded") === -1) {
    return parameters;
  }

  postData.contents.split("&").forEach(function (part) {
    if (!part) return;
    const separator = part.indexOf("=");
    const rawName = separator === -1 ? part : part.slice(0, separator);
    const rawValue = separator === -1 ? "" : part.slice(separator + 1);

    try {
      const name = decodeURIComponent(rawName.replace(/\+/g, " "));
      const value = decodeURIComponent(rawValue.replace(/\+/g, " "));
      if (parameters[name] === undefined) parameters[name] = value;
    } catch (error) {
      console.error("Could not decode submitted form parameter.", error);
    }
  });

  return parameters;
}

function validateSubmission_(parameters) {
  const fullName = singleLine_(parameters.fullName, 120);
  const contact = singleLine_(parameters.contact, 80);
  const email = singleLine_(parameters.email, 254).toLowerCase();
  const learningGoals = multiline_(
    parameters.learningGoals,
    MAX_LEARNING_GOALS_LENGTH
  );

  if (!fullName || !contact || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Required reservation fields are missing or invalid.");
  }

  return {
    submittedAt: new Date().toISOString(),
    fullName: fullName,
    contact: contact,
    email: email,
    learningGoals: learningGoals,
    emailedAt: ""
  };
}

function singleLine_(value, maxLength) {
  const text = String(value || "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (text.length > maxLength) {
    throw new Error("A submitted field exceeds its maximum length.");
  }

  return text;
}

function multiline_(value, maxLength) {
  const text = String(value || "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim();

  if (text.length > maxLength) {
    throw new Error("A submitted field exceeds its maximum length.");
  }

  return text;
}

function appendSubmission_(submission) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    const file = getSubmissionsFile_();
    const submissions = readSubmissions_(file);
    const isDuplicate = submissions.some(function (existingSubmission) {
      return existingSubmission.requestId === submission.requestId;
    });

    if (!isDuplicate) {
      submissions.push(submission);
      file.setContent(JSON.stringify(submissions, null, 2));
    }
  } finally {
    lock.releaseLock();
  }
}

function authorizeSubmissionStorage() {
  return DriveApp.getRootFolder().getName();
}

function sendWeeklyDigest() {
  const recipient = PropertiesService.getScriptProperties()
    .getProperty("RECIPIENT_EMAIL");
  if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    throw new Error("Set a valid RECIPIENT_EMAIL in the script properties.");
  }

  const fileId = PropertiesService.getScriptProperties()
    .getProperty(SUBMISSIONS_FILE_ID_PROPERTY);
  if (!fileId) return;

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    const file = DriveApp.getFileById(fileId);
    const submissions = readSubmissions_(file);
    const pending = submissions.filter(function (submission) {
      return !submission.emailedAt;
    });

    if (!pending.length) return;

    const body = [
      "Weekly reservations received: " + pending.length,
      "",
      pending.map(formatSubmission_).join("\n\n------------------------------\n\n")
    ].join("\n");

    MailApp.sendEmail({
      to: recipient,
      subject: "Free Python class reservations - weekly summary (" + pending.length + ")",
      body: body
    });

    const sentAt = new Date().toISOString();
    pending.forEach(function (submission) {
      submission.emailedAt = sentAt;
    });
    file.setContent(JSON.stringify(submissions, null, 2));
  } finally {
    lock.releaseLock();
  }
}

function formatSubmission_(submission, index) {
  return [
    "Reservation " + (index + 1),
    "Submitted (UTC): " + submission.submittedAt,
    "Name: " + submission.fullName,
    "Email: " + submission.email,
    "Phone: " + (submission.contact || "Not provided"),
    "Learning goals:",
    submission.learningGoals || "Not provided"
  ].join("\n");
}

function installWeeklyDigestTrigger() {
  const recipient = PropertiesService.getScriptProperties()
    .getProperty("RECIPIENT_EMAIL");
  if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    throw new Error("Set a valid RECIPIENT_EMAIL in the script properties.");
  }

  MailApp.getRemainingDailyQuota();

  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === DIGEST_HANDLER) {
      ScriptApp.deleteTrigger(trigger);
    }
  });

  ScriptApp.newTrigger(DIGEST_HANDLER)
    .timeBased()
    .onWeekDay(ScriptApp.WeekDay.MONDAY)
    .atHour(9)
    .create();
}

function getSubmissionsFile_() {
  const properties = PropertiesService.getScriptProperties();
  const fileId = properties.getProperty(SUBMISSIONS_FILE_ID_PROPERTY);

  if (fileId) {
    return DriveApp.getFileById(fileId);
  }

  const file = DriveApp.createFile(
    SUBMISSIONS_FILE_NAME,
    "[]",
    "application/json"
  );
  properties.setProperty(SUBMISSIONS_FILE_ID_PROPERTY, file.getId());
  return file;
}

function readSubmissions_(file) {
  const content = file.getBlob().getDataAsString("UTF-8");
  const submissions = JSON.parse(content || "[]");

  if (!Array.isArray(submissions)) {
    throw new Error("The submissions JSON file must contain an array.");
  }

  return submissions;
}

function submissionResponse_(requestId, success) {
  const message = JSON.stringify({
    type: "application-submission-result",
    requestId: requestId,
    success: success
  }).replace(/</g, "\\u003c");

  const html = [
    "<!doctype html><html><head><meta charset=\"utf-8\"></head><body>",
    "<script>window.top.postMessage(",
    message,
    ", \"*\");</script>",
    "</body></html>"
  ].join("");

  return HtmlService.createHtmlOutput(html)
    .setTitle("Reservation submission")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
