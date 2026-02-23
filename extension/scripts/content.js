// content.js — runs on every page the student visits
// Responsible for scraping page text and finding email addresses

function scrapePageData() {
  // Extract all visible text from the page body
  // We walk the DOM and skip script/style/hidden elements
  const bodyText = extractVisibleText(document.body);

  // Find email addresses on the page using regex
  const emailRegex = /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g;
  const rawEmails = bodyText.match(emailRegex) || [];

  // Also check href="mailto:..." links
  const mailtoLinks = Array.from(
    document.querySelectorAll('a[href^="mailto:"]'),
  ).map((a) => a.href.replace("mailto:", "").split("?")[0].trim());

  // Deduplicate emails
  const allEmails = [...new Set([...rawEmails, ...mailtoLinks])];

  // Filter out obvious non-human emails (noreply, support, etc.)
  const filteredEmails = allEmails.filter((email) => {
    const lower = email.toLowerCase();
    return (
      !lower.includes("noreply") &&
      !lower.includes("no-reply") &&
      !lower.includes("donotreply") &&
      !lower.includes("unsubscribe") &&
      !lower.includes("example.com")
    );
  });

  // Get page title and URL for context
  const pageTitle = document.title;
  const pageUrl = window.location.href;

  // Trim body text to avoid sending too much (max ~3000 chars)
  const trimmedText = bodyText.slice(0, 3000);

  return {
    pageTitle,
    pageUrl,
    bodyText: trimmedText,
    emails: filteredEmails,
  };
}

function extractVisibleText(element) {
  // Skip these tags entirely
  const skipTags = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "SVG", "HEAD"]);

  let text = "";

  function walk(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const trimmed = node.textContent.trim();
      if (trimmed) text += trimmed + " ";
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;
    if (skipTags.has(node.tagName)) return;

    // Skip hidden elements
    const style = window.getComputedStyle(node);
    if (style.display === "none" || style.visibility === "hidden") return;

    for (const child of node.childNodes) {
      walk(child);
    }
  }

  walk(element);
  return text.replace(/\s+/g, " ").trim();
}

// Listen for messages from popup.js
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "scrape") {
    const data = scrapePageData();
    sendResponse(data);
  }
  return true; // keep channel open for async
});
