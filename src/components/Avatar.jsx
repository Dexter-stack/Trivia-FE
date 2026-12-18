import { avatarClass, initial } from '../ui/look';

export default function Avatar({ id, name, large = false }) {
  return (
    <span className={`avatar ${avatarClass(id)}${large ? ' avatar--lg' : ''}`} aria-hidden="true">
      {initial(name)}
    </span>
  );
}
