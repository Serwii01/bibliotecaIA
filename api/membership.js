import {membership} from '../backend/membership.mjs';

export default {
  fetch(request) {
    return membership(request, process.env);
  },
};
