import { Navigate, useLocation, useParams } from "react-router-dom";

export default function MenuPage() {
  const { partnerSlug, storeSlug } = useParams();
  const { search, hash } = useLocation();
  return <Navigate to={`/${partnerSlug}/${storeSlug}${search}${hash}`} replace />;
}
