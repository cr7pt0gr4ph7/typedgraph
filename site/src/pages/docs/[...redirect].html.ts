// The pages at old addresses, which only lead to another page.
import { redirects } from '../../docs';
import { type Redirect, redirectHtml } from '../../docs-redirects';

export async function getStaticPaths() {
  return (await redirects()).map((redirect) => ({ params: { redirect: redirect.slug }, props: { redirect } }));
}

export const GET = ({ props }: { props: { redirect: Redirect } }) => new Response(redirectHtml(props.redirect), { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
