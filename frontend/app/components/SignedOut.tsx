import { Link } from "react-router";

function SignedOut() {
    return (
        <p className='page-message'>
            You're signed out. <Link to='/'>Go to the home page</Link> to sign in again.
        </p>
    );
}

export default SignedOut;
