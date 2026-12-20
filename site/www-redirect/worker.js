// www.kavralabs.app has no pages of its own. Every request is sent to the same path on
// kavralabs.app with a permanent redirect, so people and search engines end up on one address.
export default {
  fetch(request) {
    const url = new URL(request.url);
    url.hostname = "kavralabs.app";
    url.protocol = "https:";
    url.port = "";
    return Response.redirect(url.toString(), 301);
  },
};
