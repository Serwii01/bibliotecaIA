import {membership} from '../../backend/membership.mjs';

export const onRequest = ({request, env}) => membership(request, env);
