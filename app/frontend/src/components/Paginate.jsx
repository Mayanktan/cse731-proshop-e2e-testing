import { Pagination } from 'react-bootstrap';
import { Link } from 'react-router-dom';

// FIX (BUG-13): <Pagination.Item as={Link}> does not render a router link in react-bootstrap
// 2.x (it produced <a href="#" as="[object Object]">), so the page links did nothing.
// Each page is now a real <Link> styled as a Bootstrap page link.
const Paginate = ({ pages, page, isAdmin = false, keyword = '' }) => {
  const pageUrl = (n) =>
    !isAdmin
      ? keyword
        ? `/search/${keyword}/page/${n}`
        : `/page/${n}`
      : `/admin/productlist/${n}`;

  return (
    pages > 1 && (
      <Pagination>
        {[...Array(pages).keys()].map((x) => (
          <li key={x + 1} className={`page-item${x + 1 === page ? ' active' : ''}`}>
            <Link
              className='page-link'
              to={pageUrl(x + 1)}
              aria-current={x + 1 === page ? 'page' : undefined}
            >
              {x + 1}
            </Link>
          </li>
        ))}
      </Pagination>
    )
  );
};

export default Paginate;
