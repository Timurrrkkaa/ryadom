import ProfileForm from '../components/ProfileForm';
import { Screen } from '../components/ui';

export default function ProfileSetup() {
  return (
    <Screen>
      <div className="text-center">
        <h1 className="text-2xl font-semibold">Давай знакомиться</h1>
        <p className="mt-1 text-stone-500">Партнёр увидит твоё имя, город и время у тебя</p>
      </div>
      <ProfileForm submitLabel="Продолжить" />
    </Screen>
  );
}
