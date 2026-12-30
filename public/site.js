const share = document.getElementById("share");
share?.addEventListener("click", async () => {
  const link = document.querySelector('link[rel="canonical"]').href;
  try { await navigator.clipboard.writeText(link); share.textContent = "Link copied"; }
  catch { share.textContent = "Copy it from the address bar"; }
  setTimeout(() => (share.textContent = "Copy link"), 3000);
});
