/**
 * Retrieves a paginated collection one page at a time.
 *
 * The first response must include a non-negative `totalPages` value so the
 * caller can distinguish a complete collection from an incomplete first page.
 *
 * @template T
 * @param {(page: number) => Promise<{items: T[], pagination: {totalPages: number}}>} fetchPage
 * @returns {Promise<{items: T[], pagination: object}>}
 */
export async function fetchAllPagesSequentially(fetchPage) {
  const firstPage = await fetchPage(1);
  const totalPages = firstPage?.pagination?.totalPages;

  if (
    !Array.isArray(firstPage?.items) ||
    !Number.isSafeInteger(totalPages) ||
    totalPages < 0 ||
    (totalPages === 0 && firstPage.items.length > 0)
  ) {
    throw new Error("The server returned invalid pagination metadata.");
  }

  const items = [...firstPage.items];

  for (let page = 2; page <= totalPages; page += 1) {
    const result = await fetchPage(page);

    if (!Array.isArray(result?.items)) {
      throw new Error("The server returned an invalid paginated result.");
    }

    items.push(...result.items);
  }

  return {
    ...firstPage,
    items
  };
}
